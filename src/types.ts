import type { z } from "zod";
import type { EndpointSchema, RuntimeSchema, EventSchema, PolicySchema, EventPolicySchema, FilterSchema } from "./schema.js";
export type Endpoint = z.infer<typeof EndpointSchema>;
export type RuntimeConfig = z.infer<typeof RuntimeSchema>;
export type EventPolicy = z.infer<typeof EventPolicySchema>;
export type Filter = z.infer<typeof FilterSchema>;
export type Policy = z.infer<typeof PolicySchema>;
export type Receiver = Endpoint["eventReceivers"][string];
export type EventBody = z.infer<typeof EventSchema> & { mapped?: Record<string, unknown>; admission?: string };
export type Trigger = ReturnType<typeof import("./inbox.js").normalize>;
export interface Receipt { endpoint: string; externalId: string; fingerprint: string; trigger?: Trigger; status: string; attempts: number; nextAt: number; createdAt: number; updatedAt: number; error?: string; assessment?: { status: string; admission: string; at: number } }
export interface SourceContext {
 config(id: string): { endpoints: Endpoint[] } | undefined;
 configured(): boolean;
 atomic<T>(work: () => T): T;
 state: { keys(family: { prefix: string }): string[]; get(key: string): Receipt | undefined; set(key: string, value: Receipt | undefined): void };
 receive(trigger: Trigger): Promise<string>;
 report(id: string, health: { state: string; detail: string }): void;
}
export type InputContext = { payload?: unknown; header?: unknown; url?: unknown };

export type ReceiverDraft = Omit<Receiver, "inputMode" | "mapping"> & Partial<Pick<Receiver, "inputMode" | "mapping">>;
export type EndpointDraft = Omit<Endpoint, "enabled" | "eventReceivers" | "inputMode" | "receivePolicy" | "mapping"> & Partial<Pick<Endpoint, "inputMode" | "receivePolicy" | "mapping">> & { enabled: boolean | string; eventReceivers?: Record<string, ReceiverDraft> };
