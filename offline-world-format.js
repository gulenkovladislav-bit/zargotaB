// The offline copy is a classic script so Edge can load it alongside a file:// page.
(function (root) {
  function serializeOfflineSections(world) {
    const sections = {version: world.version, catalog: world.catalog, atlas: world.atlas};
    const json = JSON.stringify(sections);
    return '// Generated from data.json.\nwindow.ZGOfflineWorldSections = JSON.parse(' + JSON.stringify(json) + ');\n';
  }

  if (typeof module === 'object' && module.exports) module.exports = serializeOfflineSections;
  else root.zgSerializeOfflineSections = serializeOfflineSections;
})(globalThis);
