import * as fs from "fs/promises";
import * as path from "path";
import dicomParser from "dicom-parser";
import * as dcmjs from "dcmjs";
import sharp from "sharp";

export interface DicomMetadata {
  patientName?: string;
  patientId?: string;
  studyDate?: string;
  studyTime?: string;
  studyDescription?: string;
  seriesDescription?: string;
  modality?: string;
  manufacturer?: string;
  institutionName?: string;
  rows?: number;
  columns?: number;
  pixelSpacing?: number[];
  sliceThickness?: number;
  imagePosition?: number[];
  imageOrientation?: number[];
  windowCenter?: number;
  windowWidth?: number;
  rescaleIntercept?: number;
  rescaleSlope?: number;
  photometricInterpretation?: string;
  bitsAllocated?: number;
  bitsStored?: number;
  samplesPerPixel?: number;
  numberOfFrames?: number;
}

export interface DicomTag {
  tag: string;
  vr?: string;
  value: any;
  description?: string;
}

export class DicomService {
  private static instance: DicomService;

  private constructor() {}

  public static getInstance(): DicomService {
    if (!DicomService.instance) {
      DicomService.instance = new DicomService();
    }
    return DicomService.instance;
  }

  /**
   * Parse a DICOM file and extract its data
   */
  public async parseDicomFile(filePath: string): Promise<dicomParser.DataSet> {
    try {
      const fileBuffer = await fs.readFile(filePath);
      const byteArray = new Uint8Array(fileBuffer);
      const dataSet = dicomParser.parseDicom(byteArray);
      return dataSet;
    } catch (error) {
      throw new Error(`Failed to parse DICOM file: ${error}`);
    }
  }

  /**
   * Extract metadata from a DICOM file
   */
  public async extractMetadata(filePath: string): Promise<DicomMetadata> {
    const dataSet = await this.parseDicomFile(filePath);

    const metadata: DicomMetadata = {
      patientName: this.getStringValue(dataSet, "x00100010"),
      patientId: this.getStringValue(dataSet, "x00100020"),
      studyDate: this.getStringValue(dataSet, "x00080020"),
      studyTime: this.getStringValue(dataSet, "x00080030"),
      studyDescription: this.getStringValue(dataSet, "x00081030"),
      seriesDescription: this.getStringValue(dataSet, "x0008103e"),
      modality: this.getStringValue(dataSet, "x00080060"),
      manufacturer: this.getStringValue(dataSet, "x00080070"),
      institutionName: this.getStringValue(dataSet, "x00080080"),
      rows: this.getIntValue(dataSet, "x00280010"),
      columns: this.getIntValue(dataSet, "x00280011"),
      pixelSpacing: this.getFloatArrayValue(dataSet, "x00280030"),
      sliceThickness: this.getFloatValue(dataSet, "x00180050"),
      imagePosition: this.getFloatArrayValue(dataSet, "x00200032"),
      imageOrientation: this.getFloatArrayValue(dataSet, "x00200037"),
      windowCenter: this.getFloatValue(dataSet, "x00281050"),
      windowWidth: this.getFloatValue(dataSet, "x00281051"),
      rescaleIntercept: this.getFloatValue(dataSet, "x00281052"),
      rescaleSlope: this.getFloatValue(dataSet, "x00281053"),
      photometricInterpretation: this.getStringValue(dataSet, "x00280004"),
      bitsAllocated: this.getIntValue(dataSet, "x00280100"),
      bitsStored: this.getIntValue(dataSet, "x00280101"),
      samplesPerPixel: this.getIntValue(dataSet, "x00280002"),
      numberOfFrames: this.getIntValue(dataSet, "x00280008"),
    };

    return metadata;
  }

  /**
   * Get all DICOM tags from a file
   */
  public async getAllTags(filePath: string): Promise<DicomTag[]> {
    const dataSet = await this.parseDicomFile(filePath);
    const tags: DicomTag[] = [];

    for (const propertyName in dataSet.elements) {
      const element = dataSet.elements[propertyName];
      const tag = element.tag;

      let value: any;
      if (element.vr === "SQ") {
        value = "Sequence";
      } else if (element.dataOffset && element.length) {
        const data = dataSet.byteArray.slice(
          element.dataOffset,
          element.dataOffset + element.length
        );
        value = this.decodeValue(element.vr, data);
      }

      tags.push({
        tag: this.formatTag(tag),
        vr: element.vr,
        value: value,
        description: this.getTagDescription(tag),
      });
    }

    return tags;
  }

  /**
   * Search for specific DICOM tags by keyword
   */
  public async searchTags(
    filePath: string,
    keyword: string
  ): Promise<DicomTag[]> {
    const allTags = await this.getAllTags(filePath);
    const keywordLower = keyword.toLowerCase();

    return allTags.filter((tag) => {
      const descriptionMatch = tag.description
        ?.toLowerCase()
        .includes(keywordLower);
      const tagMatch = tag.tag.toLowerCase().includes(keywordLower);
      const valueMatch = String(tag.value).toLowerCase().includes(keywordLower);

      return descriptionMatch || tagMatch || valueMatch;
    });
  }

  /**
   * Convert DICOM to PNG image
   */
  public async convertToPng(
    dicomPath: string,
    outputPath: string
  ): Promise<void> {
    try {
      const dataSet = await this.parseDicomFile(dicomPath);

      const rows = this.getIntValue(dataSet, "x00280010");
      const columns = this.getIntValue(dataSet, "x00280011");
      const bitsAllocated = this.getIntValue(dataSet, "x00280100") || 16;
      const samplesPerPixel = this.getIntValue(dataSet, "x00280002") || 1;

      if (!rows || !columns) {
        throw new Error("Cannot extract image dimensions from DICOM file");
      }

      // Extract pixel data
      const pixelDataElement = dataSet.elements.x7fe00010;
      if (!pixelDataElement) {
        throw new Error("No pixel data found in DICOM file");
      }

      const pixelData = new Uint8Array(
        dataSet.byteArray.buffer,
        pixelDataElement.dataOffset,
        pixelDataElement.length
      );

      // Apply window level/width if present
      const windowCenter = this.getFloatValue(dataSet, "x00281050") || 128;
      const windowWidth = this.getFloatValue(dataSet, "x00281051") || 256;
      const rescaleIntercept = this.getFloatValue(dataSet, "x00281052") || 0;
      const rescaleSlope = this.getFloatValue(dataSet, "x00281053") || 1;

      // Convert pixel data to 8-bit grayscale
      const processedPixels = this.applyWindowLevel(
        pixelData,
        windowCenter,
        windowWidth,
        rescaleIntercept,
        rescaleSlope,
        bitsAllocated
      );

      // Create image using sharp
      await sharp(processedPixels, {
        raw: {
          width: columns,
          height: rows,
          channels: 1,
        },
      })
        .png()
        .toFile(outputPath);
    } catch (error) {
      throw new Error(`Failed to convert DICOM to PNG: ${error}`);
    }
  }

  /**
   * Extract frame from multi-frame DICOM
   */
  public async extractFrame(
    dicomPath: string,
    frameNumber: number,
    outputPath: string
  ): Promise<void> {
    const metadata = await this.extractMetadata(dicomPath);

    if (!metadata.numberOfFrames || metadata.numberOfFrames <= 1) {
      throw new Error("DICOM file does not contain multiple frames");
    }

    if (frameNumber < 0 || frameNumber >= metadata.numberOfFrames) {
      throw new Error(
        `Frame number ${frameNumber} is out of range (0-${
          metadata.numberOfFrames - 1
        })`
      );
    }

    // This is a simplified version - full implementation would extract specific frame
    // For now, we'll convert the first frame
    await this.convertToPng(dicomPath, outputPath);
  }

  /**
   * Anonymize DICOM file by removing patient information
   */
  public async anonymizeDicom(
    inputPath: string,
    outputPath: string
  ): Promise<void> {
    const fileBuffer = await fs.readFile(inputPath);
    const byteArray = new Uint8Array(fileBuffer);

    // Parse using dcmjs for easier manipulation
    const dicomDict = dcmjs.data.DicomMessage.readFile(byteArray.buffer);
    const dataset = dcmjs.data.DicomMetaDictionary.naturalizeDataset(
      dicomDict.dict
    );

    // Remove patient identifying information
    const tagsToRemove = [
      "PatientName",
      "PatientID",
      "PatientBirthDate",
      "PatientSex",
      "PatientAge",
      "PatientAddress",
      "PatientTelephoneNumbers",
      "ReferringPhysicianName",
      "InstitutionName",
      "InstitutionAddress",
      "StationName",
    ];

    tagsToRemove.forEach((tag) => {
      if (dataset[tag]) {
        delete dataset[tag];
      }
    });

    // Set anonymized values
    dataset.PatientName = "ANONYMIZED";
    dataset.PatientID = "ANON-" + Date.now();

    // Convert back to DICOM format
    const denaturalizedDataset =
      dcmjs.data.DicomMetaDictionary.denaturalizeDataset(dataset);
    const newDicomDict = new dcmjs.data.DicomDict(denaturalizedDataset);
    const newBuffer = newDicomDict.write();

    await fs.writeFile(outputPath, Buffer.from(newBuffer));
  }

  // Helper methods
  private getStringValue(
    dataSet: dicomParser.DataSet,
    tag: string
  ): string | undefined {
    return dataSet.string(tag);
  }

  private getIntValue(
    dataSet: dicomParser.DataSet,
    tag: string
  ): number | undefined {
    return dataSet.intString(tag);
  }

  private getFloatValue(
    dataSet: dicomParser.DataSet,
    tag: string
  ): number | undefined {
    return dataSet.floatString(tag);
  }

  private getFloatArrayValue(
    dataSet: dicomParser.DataSet,
    tag: string
  ): number[] | undefined {
    const element = dataSet.elements[tag];
    if (!element) return undefined;

    const numItems = element.length / 8; // Assuming double precision
    const result: number[] = [];

    for (let i = 0; i < numItems; i++) {
      const value = dataSet.floatString(tag, i);
      if (value !== undefined) {
        result.push(value);
      }
    }

    return result.length > 0 ? result : undefined;
  }

  private formatTag(tag: string): string {
    // Format tag as (GGGG,EEEE)
    const group = tag.substring(1, 5).toUpperCase();
    const element = tag.substring(5).toUpperCase();
    return `(${group},${element})`;
  }

  private decodeValue(vr: string | undefined, data: Uint8Array): any {
    if (!vr) return data;

    switch (vr) {
      case "UI":
      case "SH":
      case "LO":
      case "ST":
      case "LT":
      case "UT":
      case "PN":
      case "CS":
        return new TextDecoder().decode(data).trim();
      case "US":
        return new DataView(
          data.buffer,
          data.byteOffset,
          data.byteLength
        ).getUint16(0, true);
      case "SS":
        return new DataView(
          data.buffer,
          data.byteOffset,
          data.byteLength
        ).getInt16(0, true);
      case "UL":
        return new DataView(
          data.buffer,
          data.byteOffset,
          data.byteLength
        ).getUint32(0, true);
      case "SL":
        return new DataView(
          data.buffer,
          data.byteOffset,
          data.byteLength
        ).getInt32(0, true);
      case "FL":
        return new DataView(
          data.buffer,
          data.byteOffset,
          data.byteLength
        ).getFloat32(0, true);
      case "FD":
        return new DataView(
          data.buffer,
          data.byteOffset,
          data.byteLength
        ).getFloat64(0, true);
      default:
        return data;
    }
  }

  private getTagDescription(tag: string): string {
    const tagDescriptions: { [key: string]: string } = {
      x00100010: "Patient Name",
      x00100020: "Patient ID",
      x00080020: "Study Date",
      x00080030: "Study Time",
      x00080060: "Modality",
      x00080070: "Manufacturer",
      x00080080: "Institution Name",
      x00081030: "Study Description",
      x0008103e: "Series Description",
      x00280010: "Rows",
      x00280011: "Columns",
      x00280030: "Pixel Spacing",
      x00180050: "Slice Thickness",
      x00200032: "Image Position",
      x00200037: "Image Orientation",
      x00281050: "Window Center",
      x00281051: "Window Width",
      x00281052: "Rescale Intercept",
      x00281053: "Rescale Slope",
    };

    return tagDescriptions[tag] || "Unknown";
  }

  private applyWindowLevel(
    pixelData: Uint8Array,
    windowCenter: number,
    windowWidth: number,
    rescaleIntercept: number,
    rescaleSlope: number,
    bitsAllocated: number
  ): Uint8Array {
    const numPixels = pixelData.length / (bitsAllocated / 8);
    const output = new Uint8Array(numPixels);

    const minValue = windowCenter - windowWidth / 2;
    const maxValue = windowCenter + windowWidth / 2;

    for (let i = 0; i < numPixels; i++) {
      let pixelValue: number;

      if (bitsAllocated === 8) {
        pixelValue = pixelData[i];
      } else if (bitsAllocated === 16) {
        pixelValue = (pixelData[i * 2 + 1] << 8) | pixelData[i * 2];
      } else {
        pixelValue = pixelData[i];
      }

      // Apply rescale
      pixelValue = pixelValue * rescaleSlope + rescaleIntercept;

      // Apply window level
      if (pixelValue <= minValue) {
        output[i] = 0;
      } else if (pixelValue >= maxValue) {
        output[i] = 255;
      } else {
        output[i] = Math.round(((pixelValue - minValue) / windowWidth) * 255);
      }
    }

    return output;
  }
}
