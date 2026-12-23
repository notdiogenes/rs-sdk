// One read from the signed-in supervisor process. Never include AWS error text in the response.
let outcome: Promise<string> | undefined;
export function checkLightsail() {
    return outcome ??= readOnce().catch(() => 'unavailable');
}

async function readOnce() {
    const { LightsailClient, GetInstanceMetricDataCommand } = await import('./lightsail-check-sdk.generated.js');
    const client = new LightsailClient({
        region: 'us-east-1', endpoint: 'https://lightsail.us-east-1.amazonaws.com', maxAttempts: 1,
    });
    const end = Math.floor(Date.now() / 300000) * 300000;
    try {
        const response = await client.send(new GetInstanceMetricDataCommand({
            instanceName: 'rs-sdk-lite', metricName: 'CPUUtilization', unit: 'Percent',
            period: 300, statistics: ['Average'], startTime: new Date(end - 1800000), endTime: new Date(end),
        }), { abortSignal: AbortSignal.timeout(8500) });
        return response.metricData?.some((p: { average?: number }) => Number.isFinite(p.average))
            ? 'read-succeeded' : 'authorized-no-data';
    } catch (error) {
        if (!(error instanceof Error)) return 'unavailable';
        if (error.name === 'CredentialsProviderError')
            return error.message === 'Could not load credentials from any providers'
                ? 'no-credentials-resolved' : 'credential-provider-error';
        if (['AccessDenied', 'AccessDeniedException', 'UnauthorizedOperation'].includes(error.name)) return 'access-denied';
        if (['UnauthenticatedException', 'ExpiredTokenException', 'InvalidClientTokenId', 'UnrecognizedClientException',
            'InvalidSignatureException'].includes(error.name)) return 'authentication-failed';
        return 'unavailable';
    } finally {
        client.destroy();
    }
}
