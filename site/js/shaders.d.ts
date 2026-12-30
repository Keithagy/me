declare module '*.glsl' {
  const source: string;
  export default source;
}

declare module '*.as' {
  const bytes: Uint8Array<ArrayBuffer>;
  export default bytes;
}

declare module '*.ts?worker' {
  const source: string;
  export default source;
}
