// One transaction includes its native mutation AND frontend confirmation.
let tail: Promise<unknown> = Promise.resolve();
let failure: unknown = null;
let revision = 0;
let replacements = 0;

export const documentRevision = () => revision;
export const isDocumentReplacing = () => replacements > 0;

export function runDocumentOperation<T>(operation: () => Promise<T>): Promise<T> {
  const result = tail.then(() => {
    if (failure) throw failure;
    return operation();
  });
  tail = result.catch(() => {});
  return result;
}

export function commitDocumentOperation<T>(operation: () => Promise<T>): Promise<T> {
  return runDocumentOperation(async () => {
    try {
      return await operation();
    } catch (error) {
      // Do not let save/undo silently accept an unconfirmed optimistic buffer.
      failure = error;
      throw error;
    }
  });
}

export function replaceDocument<T>(operation: () => Promise<T>): Promise<T> {
  // Invalidate pending visual responses immediately, while keeping native work ordered.
  revision++;
  replacements++;
  const result = tail.then(async () => {
    const value = await operation();
    failure = null;
    return value;
  }).finally(() => { replacements--; });
  tail = result.catch(() => {});
  return result;
}
