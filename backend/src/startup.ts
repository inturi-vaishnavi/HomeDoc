export async function startAfterStorageInitialization(
  initializeStorage: () => Promise<void>,
  listen: () => void,
  onInitializationError: (error: unknown) => void,
): Promise<boolean> {
  try {
    await initializeStorage();
  } catch (error: unknown) {
    onInitializationError(error);
    return false;
  }

  listen();
  return true;
}
