import type { RuntimeOperations } from './dashboard-runtime-api';

export const fleetRuntimeProtocol = 1;
export const fleetSupervisorPolicyVersion = 1;

export type RuntimeRequest = {
    path: string;
    method: string;
    headers: [string, string][];
    body?: string;
};

function headerEntries(headers: Headers) {
    const entries: [string, string][] = [];
    headers.forEach((value, key) => entries.push([key, value]));
    return entries;
}

export async function encodeRequest(request: Request, includeBody = true): Promise<RuntimeRequest> {
    const { pathname, search } = new URL(request.url);
    return {
        path: pathname + search, method: request.method, headers: headerEntries(request.headers),
        body: includeBody && request.body ? await request.text() : undefined,
    };
}

export function decodeRequest(request: RuntimeRequest) {
    return new Request('http://fleet-supervisor' + request.path, {
        method: request.method, headers: request.headers, body: request.body,
    });
}

export async function encodeResponse(response: Response) {
    return { status: response.status, headers: headerEntries(response.headers), body: response.body ? await response.text() : null };
}

export function decodeResponse({ body, status, headers }: Awaited<ReturnType<typeof encodeResponse>>) {
    return new Response(body, { status, headers });
}

export type RuntimeCall = <K extends keyof RuntimeOperations>(
    operation: K, ...args: Parameters<RuntimeOperations[K]>
) => Promise<Awaited<ReturnType<RuntimeOperations[K]>>>;

export type RuntimeHealth = { protocol: number; pid: number; canCopyPlan?: true };

export function dashboardRuntimeClient(send: (path: string, options: RequestInit) => Promise<Response>) {
    async function health() {
        const response = await send('/health', { signal: AbortSignal.timeout(2000) });
        if (!response.ok) throw new Error('Fleet Desk runtime is unavailable.');
        const status = await response.json() as RuntimeHealth;
        if (status.protocol !== fleetRuntimeProtocol || !Number.isSafeInteger(status.pid) || status.pid < 1) {
            throw new Error('Fleet Desk runtime protocol is incompatible.');
        }
        return status;
    }

    const call: RuntimeCall = async (operation, ...args) => {
        const response = await send('/rpc', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ protocol: fleetRuntimeProtocol, operation, args: args.map(value => ({ value })) }),
            signal: AbortSignal.timeout(90_000),
        });
        const result = await response.json();
        if (!response.ok) {
            const error = new Error(result.error ?? 'Fleet Desk runtime operation failed.');
            error.name = result.name ?? 'Error';
            throw error;
        }
        return result.value;
    };
    return { health, call };
}

export function connectDashboardRuntime(socket: string) {
    return dashboardRuntimeClient((path, options) => fetch('http://fleet-runtime' + path, { ...options, unix: socket }));
}
