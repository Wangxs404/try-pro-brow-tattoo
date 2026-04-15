import { NextResponse } from 'next/server';

export async function POST(request: Request) {
  try {
    const { image, mask } = await request.json();

    if (!process.env.REPLICATE_API_TOKEN) {
      return NextResponse.json(
        { error: 'REPLICATE_API_TOKEN is not set' },
        { status: 500 }
      );
    }

    const response = await fetch('https://api.replicate.com/v1/predictions', {
      method: 'POST',
      headers: {
        Authorization: `Token ${process.env.REPLICATE_API_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        version:
          'c2e2e924a4d621fc5cb68d83d16853fc42d76ee64db59f3c7d612e4dcf1944e0', // okaris/lama
        input: {
          image,
          mask,
        },
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      return NextResponse.json({ error }, { status: response.status });
    }

    const prediction = await response.json();

    // Polling for the result
    let predictionResult = prediction;
    while (
      predictionResult.status !== 'succeeded' &&
      predictionResult.status !== 'failed'
    ) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const pollingResponse = await fetch(
        `https://api.replicate.com/v1/predictions/${predictionResult.id}`,
        {
          headers: {
            Authorization: `Token ${process.env.REPLICATE_API_TOKEN}`,
          },
        }
      );
      predictionResult = await pollingResponse.json();
    }

    if (predictionResult.status === 'failed') {
      return NextResponse.json({ error: 'Prediction failed' }, { status: 500 });
    }

    return NextResponse.json({ output: predictionResult.output });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
