import type { EndpointDraft as Endpoint } from "./types.js";
import React from "react";
export declare const createSource: () => Endpoint;
export declare function Shell({ children }: React.PropsWithChildren): React.JSX.Element;
export declare function WebhookSources({ value, onChange, saved, onPolicy, baseUrl, }: {
    value: Endpoint[];
    saved?: Endpoint[];
    onChange: (value: Endpoint[]) => void;
    onPolicy?: () => void;
    baseUrl?: string;
}): React.JSX.Element;
export declare function SourceEditor({ endpoint: e, error, saved, onChange, onDiscard, onRemove, onPolicy, baseUrl, }: {
    endpoint: Endpoint;
    saved?: Endpoint;
    error?: string;
    onChange: (patch: Partial<Endpoint>) => void;
    onDiscard: () => void;
    onRemove?: () => void;
    onPolicy?: () => void;
    baseUrl: string;
}): React.JSX.Element;
export declare function WebhookPolicies({ value, onChange, endpoints, endpointId, hideTabs, }: {
    value: string;
    onChange: (value: string) => void;
    endpoints?: Endpoint[];
    endpointId?: string;
    hideTabs?: boolean;
}): React.JSX.Element;
export { WebhookSourcePanel, WebhookToolbarProvider, WebhookToolbar, } from "./source-panel.js";
export declare function endpointBots(bots: any, endpoint: any): any[];
export declare function replaceEndpointBots(bots: any, endpoint: any, rows: any): any[];
export declare function WebhookSenders(): any;
