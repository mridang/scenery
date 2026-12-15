/** The parts of `@wlearn/lightgbm`, which ships no types, that the ranker uses. */
declare module '@wlearn/lightgbm' {
  /** The WebAssembly module, for the one call the package does not wrap. */
  interface LightGbmModule {
    _malloc(bytes: number): number;
    _free(pointer: number): void;
    readonly HEAPU8: Uint8Array;
    setValue(pointer: number, value: number, type: 'i32'): void;
    UTF8ToString(pointer: number): string;
    _wl_lgb_get_last_error(): number;
    _wl_lgb_dataset_set_field(
      dataset: number,
      field: number,
      values: number,
      length: number,
      dtype: number,
    ): number;
  }

  const lightgbm: {
    loadLGB(): Promise<LightGbmModule>;
    Dataset: new (
      data: Float32Array,
      rows: number,
      columns: number,
      parameters: string,
    ) => {
      readonly handle: number;
      setLabel(labels: Float32Array): void;
      dispose(): void;
    };
    Booster: new (
      dataset: number,
      parameters: string,
    ) => {
      update(): boolean;
      predict(data: Float32Array, rows: number, columns: number): Float64Array;
      dispose(): void;
    };
  };

  export default lightgbm;
}
