declare module "dcmjs" {
  export namespace data {
    export class DicomMessage {
      static readFile(buffer: ArrayBuffer): DicomMessage;
      dict: any;
    }

    export class DicomMetaDictionary {
      static naturalizeDataset(dict: any): any;
      static denaturalizeDataset(dataset: any): any;
    }

    export class DicomDict {
      constructor(dataset: any);
      write(): ArrayBuffer;
    }
  }
}
