'use client';

import type React from 'react';
import { useRef, useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { Label } from '@/components/ui/label';
import { Loader2, Upload, Eraser } from 'lucide-react';
import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';

export default function BrowTool() {
  const [image, setImage] = useState<string | null>(null);
  const [inpaintedImage, setInpaintedImage] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  // Brow customization state
  const [thickness, setThickness] = useState(10);
  const [spacing, setSpacing] = useState(0); // Offset from center
  const [archHeight, setArchHeight] = useState(0);
  const [color, setColor] = useState('#4a3b32'); // Default dark brown

  const imageRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Landmarks state
  const [leftBrowPoints, setLeftBrowPoints] = useState<any[]>([]);
  const [rightBrowPoints, setRightBrowPoints] = useState<any[]>([]);
  const [faceWidth, setFaceWidth] = useState(0);

  // Initialize face landmarker
  const [faceLandmarker, setFaceLandmarker] = useState<FaceLandmarker | null>(
    null
  );

  useEffect(() => {
    const initLandmarker = async () => {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm'
      );
      const landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
          delegate: 'GPU',
        },
        outputFaceBlendshapes: false,
        runningMode: 'IMAGE',
        numFaces: 1,
      });
      setFaceLandmarker(landmarker);
    };
    initLandmarker();
  }, []);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        setImage(event.target?.result as string);
        setInpaintedImage(null);
        setLeftBrowPoints([]);
        setRightBrowPoints([]);
      };
      reader.readAsDataURL(file);
    }
  };

  const processImage = async () => {
    if (!imageRef.current || !canvasRef.current || !faceLandmarker) return;

    setIsProcessing(true);
    try {
      // 1. Detect face landmarks
      const results = faceLandmarker.detect(imageRef.current);

      if (!results.faceLandmarks || results.faceLandmarks.length === 0) {
        alert('No face detected. Please try a different photo.');
        setIsProcessing(false);
        return;
      }

      const landmarks = results.faceLandmarks[0];

      // Store brow points for drawing SVG
      // Left eyebrow indices (MediaPipe): 46, 53, 52, 65, 55 (upper) / 70, 63, 105, 66, 107 (lower)
      // Right eyebrow indices: 276, 283, 282, 295, 285 (upper) / 300, 293, 334, 296, 336 (lower)
      // We just need a few key points to construct our own brow
      const leftInner = landmarks[55]; // Inner edge
      const leftArch = landmarks[52]; // Arch
      const leftOuter = landmarks[46]; // Outer edge

      const rightInner = landmarks[285]; // Inner edge
      const rightArch = landmarks[282]; // Arch
      const rightOuter = landmarks[276]; // Outer edge

      // Auxiliary lines points (based on facial structure)
      // 1. Nose wing to inner eye corner (Inner brow line)
      // 2. Nose wing to outer eye corner (Outer brow line)
      // 3. Nose wing through pupil (Arch line)
      const leftNose = landmarks[327];
      const rightNose = landmarks[98];
      const leftPupil = landmarks[468]; // approximate
      const rightPupil = landmarks[473];

      setLeftBrowPoints([leftInner, leftArch, leftOuter, leftNose, leftPupil]);
      setRightBrowPoints([
        rightInner,
        rightArch,
        rightOuter,
        rightNose,
        rightPupil,
      ]);

      // Face width reference (e.g., between ears or cheekbones)
      const leftCheek = landmarks[234];
      const rightCheek = landmarks[454];
      const dist = Math.abs(rightCheek.x - leftCheek.x);
      setFaceWidth(dist);

      // 2. Generate mask for Lama model
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      canvas.width = imageRef.current.naturalWidth;
      canvas.height = imageRef.current.naturalHeight;

      // Fill black background
      ctx.fillStyle = 'black';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw white over eyebrows for the mask
      ctx.fillStyle = 'white';

      const drawThickLine = (indices: number[]) => {
        ctx.beginPath();
        const first = landmarks[indices[0]];
        ctx.moveTo(first.x * canvas.width, first.y * canvas.height);
        for (let i = 1; i < indices.length; i++) {
          const pt = landmarks[indices[i]];
          ctx.lineTo(pt.x * canvas.width, pt.y * canvas.height);
        }
        ctx.lineWidth = 30; // Thick enough to cover the brow completely
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'white';
        ctx.stroke();
      };

      // Left eyebrow points
      drawThickLine([46, 53, 52, 65, 55, 70, 63, 105, 66, 107]);
      // Right eyebrow points
      drawThickLine([276, 283, 282, 295, 285, 300, 293, 334, 296, 336]);

      const maskDataUrl = canvas.toDataURL('image/png');

      // 3. Call Lama inpainting API
      const response = await fetch('/api/inpaint', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: image,
          mask: maskDataUrl,
        }),
      });

      const data = await response.json();

      if (response.ok && data.output) {
        setInpaintedImage(data.output);
      } else {
        alert('Inpainting failed: ' + (data.error || 'Unknown error'));
      }
    } catch (error) {
      console.error(error);
      alert('An error occurred during processing.');
    } finally {
      setIsProcessing(false);
    }
  };

  // SVG Drawing Logic
  const renderSVG = () => {
    if (
      !inpaintedImage ||
      leftBrowPoints.length === 0 ||
      rightBrowPoints.length === 0
    )
      return null;

    const imgWidth = imageRef.current?.width || 800;
    const imgHeight = imageRef.current?.height || 600;

    // Destructure points
    const [lInner, lArch, lOuter, lNose, lPupil] = leftBrowPoints;
    const [rInner, rArch, rOuter, rNose, rPupil] = rightBrowPoints;

    // Helper to generate a curved path for an eyebrow
    const generateBrowPath = (
      inner: any,
      arch: any,
      outer: any,
      isLeft: boolean
    ) => {
      // Adjust points based on state
      // Spacing: move inner points horizontally
      const spaceOffset = (spacing / 100) * faceWidth * (isLeft ? -1 : 1);

      const p1 = {
        x: (inner.x + spaceOffset) * imgWidth,
        y: inner.y * imgHeight,
      };
      const p2 = {
        x: arch.x * imgWidth,
        y: (arch.y - archHeight / 200) * imgHeight,
      }; // Arch adjustment
      const p3 = { x: outer.x * imgWidth, y: outer.y * imgHeight };

      // We use a simple quadratic curve for the top, and another for the bottom
      const thick = thickness / 2;

      // Top curve
      const topPath = `M ${p1.x} ${p1.y - thick} Q ${p2.x} ${p2.y - thick - 2} ${p3.x} ${p3.y}`;
      // Bottom curve
      const bottomPath = `Q ${p2.x} ${p2.y + thick} ${p1.x} ${p1.y + thick}`;

      return `${topPath} ${bottomPath} Z`;
    };

    return (
      <svg
        ref={svgRef}
        className="absolute top-0 left-0 w-full h-full pointer-events-none"
        viewBox={`0 0 ${imgWidth} ${imgHeight}`}
      >
        <path
          d={generateBrowPath(lInner, lArch, lOuter, true)}
          fill={color}
          opacity={0.8}
        />
        <path
          d={generateBrowPath(rInner, rArch, rOuter, false)}
          fill={color}
          opacity={0.8}
        />
        {/* Golden Ratio Auxiliary Lines (Industry Standard) */}
        {lNose && (
          <>
            {/* Left Brow Aux Lines */}
            <line
              x1={lNose.x * imgWidth}
              y1={lNose.y * imgHeight}
              x2={lInner.x * imgWidth}
              y2={lInner.y * imgHeight - 20}
              stroke="cyan"
              strokeWidth="1"
              opacity={0.3}
              strokeDasharray="4"
            />
            <line
              x1={lNose.x * imgWidth}
              y1={lNose.y * imgHeight}
              x2={lOuter.x * imgWidth}
              y2={lOuter.y * imgHeight - 20}
              stroke="cyan"
              strokeWidth="1"
              opacity={0.3}
              strokeDasharray="4"
            />
            {/* Right Brow Aux Lines */}
            <line
              x1={rNose.x * imgWidth}
              y1={rNose.y * imgHeight}
              x2={rInner.x * imgWidth}
              y2={rInner.y * imgHeight - 20}
              stroke="cyan"
              strokeWidth="1"
              opacity={0.3}
              strokeDasharray="4"
            />
            <line
              x1={rNose.x * imgWidth}
              y1={rNose.y * imgHeight}
              x2={rOuter.x * imgWidth}
              y2={rOuter.y * imgHeight - 20}
              stroke="cyan"
              strokeWidth="1"
              opacity={0.3}
              strokeDasharray="4"
            />
          </>
        )}
      </svg>
    );
  };

  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-10">
          <h1 className="text-4xl font-extrabold text-slate-900 tracking-tight sm:text-5xl">
            Try Pro
          </h1>
          <p className="mt-4 text-xl text-slate-500">
            AI brow Tattoo - Virtually try before you ink.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Main Work Area */}
          <div className="md:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            {!image ? (
              <div className="border-2 border-dashed border-slate-300 rounded-xl p-12 text-center hover:bg-slate-50 transition">
                <Upload className="mx-auto h-12 w-12 text-slate-400" />
                <div className="mt-4 flex text-sm leading-6 text-slate-600 justify-center">
                  <label className="relative cursor-pointer rounded-md bg-white font-semibold text-indigo-600 focus-within:outline-none focus-within:ring-2 focus-within:ring-indigo-600 focus-within:ring-offset-2 hover:text-indigo-500">
                    <span>Upload a photo</span>
                    <input
                      type="file"
                      className="sr-only"
                      accept="image/*"
                      onChange={handleImageUpload}
                    />
                  </label>
                </div>
                <p className="text-xs leading-5 text-slate-500">
                  Front-facing face photos work best.
                </p>
              </div>
            ) : (
              <div className="relative rounded-xl overflow-hidden bg-slate-100 flex justify-center items-center">
                <img
                  ref={imageRef}
                  src={inpaintedImage || image}
                  alt="Subject"
                  className="max-h-[600px] w-auto object-contain"
                />

                {/* SVG Overlay for drawn eyebrows */}
                {renderSVG()}

                {/* Hidden canvas for mask generation */}
                <canvas ref={canvasRef} className="hidden" />

                {!inpaintedImage && (
                  <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2">
                    <Button
                      onClick={processImage}
                      disabled={isProcessing || !faceLandmarker}
                      size="lg"
                      className="shadow-lg"
                    >
                      {isProcessing ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />{' '}
                          Processing AI...
                        </>
                      ) : (
                        <>
                          <Eraser className="mr-2 h-4 w-4" /> Erase Eyebrows
                        </>
                      )}
                    </Button>
                  </div>
                )}
              </div>
            )}

            {image && (
              <div className="mt-4 flex justify-between">
                <Button
                  variant="outline"
                  onClick={() => {
                    setImage(null);
                    setInpaintedImage(null);
                  }}
                >
                  Upload Another
                </Button>
                {inpaintedImage && (
                  <Button
                    variant="outline"
                    onClick={() => setInpaintedImage(null)}
                  >
                    Reset View
                  </Button>
                )}
              </div>
            )}
          </div>

          {/* Controls Panel */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900 mb-6">
              Shape Design
            </h2>

            <div
              className="space-y-6 opacity-100 transition-opacity"
              style={{ opacity: inpaintedImage ? 1 : 0.5 }}
            >
              <div className="space-y-3">
                <div className="flex justify-between">
                  <Label>Thickness</Label>
                  <span className="text-sm text-slate-500">{thickness}</span>
                </div>
                <Slider
                  value={[thickness]}
                  onValueChange={(val) => setThickness(val[0])}
                  max={30}
                  min={2}
                  step={1}
                  disabled={!inpaintedImage}
                />
              </div>

              <div className="space-y-3">
                <div className="flex justify-between">
                  <Label>Arch Height</Label>
                  <span className="text-sm text-slate-500">{archHeight}</span>
                </div>
                <Slider
                  value={[archHeight]}
                  onValueChange={(val) => setArchHeight(val[0])}
                  max={50}
                  min={-50}
                  step={1}
                  disabled={!inpaintedImage}
                />
              </div>

              <div className="space-y-3">
                <div className="flex justify-between">
                  <Label>Spacing</Label>
                  <span className="text-sm text-slate-500">{spacing}</span>
                </div>
                <Slider
                  value={[spacing]}
                  onValueChange={(val) => setSpacing(val[0])}
                  max={20}
                  min={-20}
                  step={1}
                  disabled={!inpaintedImage}
                />
              </div>

              <div className="space-y-3">
                <Label>Ink Color</Label>
                <div className="flex gap-2">
                  {['#1a1110', '#4a3b32', '#6b5443', '#8b6c5c', '#333333'].map(
                    (c) => (
                      <button
                        type="button"
                        key={c}
                        className={`w-8 h-8 rounded-full border-2 ${color === c ? 'border-indigo-500' : 'border-transparent'}`}
                        style={{ backgroundColor: c }}
                        onClick={() => setColor(c)}
                        disabled={!inpaintedImage}
                      />
                    )
                  )}
                </div>
              </div>
            </div>

            {!inpaintedImage && (
              <div className="mt-8 p-4 bg-slate-50 rounded-lg text-sm text-slate-600">
                Erase eyebrows first to enable the AI design tools.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
