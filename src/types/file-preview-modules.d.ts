declare module "mammoth" {
  export function convertToHtml(input: {
    arrayBuffer: ArrayBuffer;
  }): Promise<{ value: string; messages: unknown[] }>;
}

declare module "read-excel-file/browser" {
  export default function readXlsxFile(
    input: Blob | File | ArrayBuffer
  ): Promise<Array<{ sheet: string; data: unknown[][] }>>;
}
