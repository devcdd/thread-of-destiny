export const errorText = (reason: unknown) => (reason instanceof Error ? reason.message : String(reason));
