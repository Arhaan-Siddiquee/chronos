export async function loadEngine(bytes) {
  const {
    instance: { exports: e },
  } = await WebAssembly.instantiate(bytes, {});
  return (input) => {
    const data = new TextEncoder().encode(JSON.stringify(input));
    if (data.length > 1048576) throw Error("Configuration exceeds 1 MiB");
    const p = e.reserve(data.length);
    new Uint8Array(e.memory.buffer, p, data.length).set(data);
    const len = e.execute(),
      out = JSON.parse(
        new TextDecoder().decode(
          new Uint8Array(e.memory.buffer, e.result(), len),
        ),
      );
    if (out.error) throw Error(out.error);
    return out;
  };
}
