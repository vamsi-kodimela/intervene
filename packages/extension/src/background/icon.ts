export async function updateIcon(enabled: boolean): Promise<void> {
  const suffix = enabled ? '' : 'disabled-';
  try {
    await chrome.action.setIcon({
      path: {
        16: `icons/icon-${suffix}16.png`,
        32: `icons/icon-${suffix}32.png`,
        48: `icons/icon-${suffix}48.png`,
        128: `icons/icon-${suffix}128.png`,
      },
    });
    await chrome.action.setTitle({ title: enabled ? 'The Intervene — intercepting' : 'The Intervene — paused' });
  } catch (err) {
    console.warn('[intervene] setIcon failed', err);
  }
}
