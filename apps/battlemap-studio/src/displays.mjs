// The user can designate their television as the macOS main display.
export function preferredDisplay(displays) {
  return displays.find(d => d.internal === false && !d.primary)
    || displays.find(d => d.internal === false)
    || displays.find(d => d.internal === undefined && !d.primary)
    || displays.find(d => d.primary)
    || displays[0];
}
