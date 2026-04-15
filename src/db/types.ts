import { payment, user } from "./schema";

export type User = typeof user.$inferSelect;
export type Payment = typeof payment.$inferSelect;
