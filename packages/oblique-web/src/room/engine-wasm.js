const quiet = () => 0;
const offlineImports = {
  open303_init: quiet,
  open303_parameters: quiet,
  open303_trigger: quiet,
  open303_release: quiet,
  open303_sample: quiet,
};

export function createEngine(module, open303Module) {
  const open303 = open303Module ? new WebAssembly.Instance(open303Module).exports : offlineImports;
  return new WebAssembly.Instance(module, { open303 }).exports;
}
