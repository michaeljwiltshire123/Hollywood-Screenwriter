import { useEffect, useRef } from 'react';

interface LaunchParams {
  files?: Array<{ getFile: () => Promise<File> }>;
}

interface LaunchQueueWindow extends Window {
  launchQueue?: {
    setConsumer: (consumer: (params: LaunchParams) => void | Promise<void>) => void;
  };
}

/**
 * Listens for OS file-handler launches (e.g. double-clicking a .screenplay file)
 * via window.launchQueue and passes both the file handle and File into the editor.
 */
export function useLaunchQueue(
  onOpenLaunchedFile: (handle: any, file: File) => void | Promise<void>
): void {
  const callbackRef = useRef(onOpenLaunchedFile);
  callbackRef.current = onOpenLaunchedFile;

  useEffect(() => {
    const win = window as LaunchQueueWindow;
    if (!win.launchQueue?.setConsumer) return;

    win.launchQueue.setConsumer(async (launchParams) => {
      const handle = launchParams?.files?.[0];
      if (!handle) return;
      try {
        const file = await handle.getFile();
        await callbackRef.current(handle, file);
      } catch (err) {
        console.error('Failed to open launched screenplay file:', err);
      }
    });
  }, []);
}
