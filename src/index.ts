#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import pino from "pino";
import { DicomService } from "@/services/dicom.service.js";
import * as fs from "fs/promises";
import * as path from "path";

// Logger setup
const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  transport: {
    target: "pino-pretty",
    options: {
      colorize: true,
      ignore: "pid,hostname",
      translateTime: "SYS:standard",
    },
  },
});

// Initialize DICOM service
const dicomService = DicomService.getInstance();

// Define tool schemas
const extractMetadataSchema = z.object({
  filePath: z.string().describe("Path to the DICOM file"),
});

const getAllTagsSchema = z.object({
  filePath: z.string().describe("Path to the DICOM file"),
});

const searchTagsSchema = z.object({
  filePath: z.string().describe("Path to the DICOM file"),
  keyword: z.string().describe("Keyword to search for in tags"),
});

const convertToPngSchema = z.object({
  dicomPath: z.string().describe("Path to the input DICOM file"),
  outputPath: z.string().describe("Path for the output PNG file"),
});

const extractFrameSchema = z.object({
  dicomPath: z.string().describe("Path to the multi-frame DICOM file"),
  frameNumber: z.number().describe("Frame number to extract (0-based)"),
  outputPath: z.string().describe("Path for the output PNG file"),
});

const anonymizeSchema = z.object({
  inputPath: z.string().describe("Path to the input DICOM file"),
  outputPath: z.string().describe("Path for the anonymized DICOM file"),
});

const listDicomFilesSchema = z.object({
  directory: z.string().describe("Directory path to search for DICOM files"),
});

const batchExtractMetadataSchema = z.object({
  directory: z.string().describe("Directory path containing DICOM files"),
});

// Define available tools
const TOOLS: Tool[] = [
  {
    name: "dicom_extract_metadata",
    description:
      "Extract metadata from a DICOM file including patient info, study details, and image parameters",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Path to the DICOM file" },
      },
      required: ["filePath"],
    },
  },
  {
    name: "dicom_get_all_tags",
    description: "Get all DICOM tags and their values from a file",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Path to the DICOM file" },
      },
      required: ["filePath"],
    },
  },
  {
    name: "dicom_search_tags",
    description: "Search for specific DICOM tags by keyword",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Path to the DICOM file" },
        keyword: {
          type: "string",
          description: "Keyword to search for in tags",
        },
      },
      required: ["filePath", "keyword"],
    },
  },
  {
    name: "dicom_convert_to_png",
    description: "Convert a DICOM image to PNG format",
    inputSchema: {
      type: "object",
      properties: {
        dicomPath: {
          type: "string",
          description: "Path to the input DICOM file",
        },
        outputPath: {
          type: "string",
          description: "Path for the output PNG file",
        },
      },
      required: ["dicomPath", "outputPath"],
    },
  },
  {
    name: "dicom_extract_frame",
    description: "Extract a specific frame from a multi-frame DICOM file",
    inputSchema: {
      type: "object",
      properties: {
        dicomPath: {
          type: "string",
          description: "Path to the multi-frame DICOM file",
        },
        frameNumber: {
          type: "number",
          description: "Frame number to extract (0-based)",
        },
        outputPath: {
          type: "string",
          description: "Path for the output PNG file",
        },
      },
      required: ["dicomPath", "frameNumber", "outputPath"],
    },
  },
  {
    name: "dicom_anonymize",
    description:
      "Anonymize a DICOM file by removing patient identifying information",
    inputSchema: {
      type: "object",
      properties: {
        inputPath: {
          type: "string",
          description: "Path to the input DICOM file",
        },
        outputPath: {
          type: "string",
          description: "Path for the anonymized DICOM file",
        },
      },
      required: ["inputPath", "outputPath"],
    },
  },
  {
    name: "dicom_list_files",
    description: "List all DICOM files in a directory",
    inputSchema: {
      type: "object",
      properties: {
        directory: {
          type: "string",
          description: "Directory path to search for DICOM files",
        },
      },
      required: ["directory"],
    },
  },
  {
    name: "dicom_batch_extract_metadata",
    description: "Extract metadata from all DICOM files in a directory",
    inputSchema: {
      type: "object",
      properties: {
        directory: {
          type: "string",
          description: "Directory path containing DICOM files",
        },
      },
      required: ["directory"],
    },
  },
];

// Create MCP server
const server = new Server(
  {
    name: "mcp-dicom-server",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// Handle tool listing
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: TOOLS,
  };
});

// Handle tool execution
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "dicom_extract_metadata": {
        const parsed = extractMetadataSchema.parse(args);
        const metadata = await dicomService.extractMetadata(parsed.filePath);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  reasoning: "Successfully extracted DICOM metadata",
                  items: [metadata],
                  text: `Extracted metadata from DICOM file: ${parsed.filePath}`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case "dicom_get_all_tags": {
        const parsed = getAllTagsSchema.parse(args);
        const tags = await dicomService.getAllTags(parsed.filePath);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  reasoning: "Retrieved all DICOM tags from file",
                  items: tags,
                  text: `Found ${tags.length} DICOM tags in file: ${parsed.filePath}`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case "dicom_search_tags": {
        const parsed = searchTagsSchema.parse(args);
        const tags = await dicomService.searchTags(
          parsed.filePath,
          parsed.keyword
        );
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  reasoning: `Searched for DICOM tags matching keyword: ${parsed.keyword}`,
                  items: tags,
                  text: `Found ${tags.length} tags matching "${parsed.keyword}" in file: ${parsed.filePath}`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case "dicom_convert_to_png": {
        const parsed = convertToPngSchema.parse(args);
        await dicomService.convertToPng(parsed.dicomPath, parsed.outputPath);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  reasoning: "Successfully converted DICOM to PNG",
                  items: [
                    {
                      input: parsed.dicomPath,
                      output: parsed.outputPath,
                    },
                  ],
                  text: `Converted DICOM to PNG: ${parsed.outputPath}`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case "dicom_extract_frame": {
        const parsed = extractFrameSchema.parse(args);
        await dicomService.extractFrame(
          parsed.dicomPath,
          parsed.frameNumber,
          parsed.outputPath
        );
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  reasoning: `Extracted frame ${parsed.frameNumber} from multi-frame DICOM`,
                  items: [
                    {
                      input: parsed.dicomPath,
                      frameNumber: parsed.frameNumber,
                      output: parsed.outputPath,
                    },
                  ],
                  text: `Extracted frame ${parsed.frameNumber} to: ${parsed.outputPath}`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case "dicom_anonymize": {
        const parsed = anonymizeSchema.parse(args);
        await dicomService.anonymizeDicom(parsed.inputPath, parsed.outputPath);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  reasoning: "Successfully anonymized DICOM file",
                  items: [
                    {
                      input: parsed.inputPath,
                      output: parsed.outputPath,
                    },
                  ],
                  text: `Anonymized DICOM file saved to: ${parsed.outputPath}`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case "dicom_list_files": {
        const parsed = listDicomFilesSchema.parse(args);
        const files = await listDicomFiles(parsed.directory);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  reasoning: `Listed DICOM files in directory: ${parsed.directory}`,
                  items: files,
                  text: `Found ${files.length} DICOM files in directory`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case "dicom_batch_extract_metadata": {
        const parsed = batchExtractMetadataSchema.parse(args);
        const results = await batchExtractMetadata(parsed.directory);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  reasoning: `Extracted metadata from all DICOM files in directory`,
                  items: results,
                  text: `Extracted metadata from ${results.length} DICOM files`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    logger.error({ error, tool: name }, "Tool execution failed");
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              reasoning: "Tool execution failed",
              items: [],
              text: `Error: ${
                error instanceof Error ? error.message : String(error)
              }`,
            },
            null,
            2
          ),
        },
      ],
      isError: true,
    };
  }
});

// Helper function to list DICOM files
async function listDicomFiles(directory: string): Promise<string[]> {
  const files: string[] = [];
  const entries = await fs.readdir(directory, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      const subFiles = await listDicomFiles(fullPath);
      files.push(...subFiles);
    } else if (entry.isFile()) {
      // Check if it's likely a DICOM file (by extension or by trying to parse)
      const ext = path.extname(entry.name).toLowerCase();
      if (ext === ".dcm" || ext === ".dicom" || ext === "") {
        files.push(fullPath);
      }
    }
  }

  return files;
}

// Helper function for batch metadata extraction
async function batchExtractMetadata(directory: string): Promise<any[]> {
  const dicomFiles = await listDicomFiles(directory);
  const results = [];

  for (const file of dicomFiles) {
    try {
      const metadata = await dicomService.extractMetadata(file);
      results.push({
        file,
        metadata,
        success: true,
      });
    } catch (error) {
      results.push({
        file,
        error: error instanceof Error ? error.message : String(error),
        success: false,
      });
    }
  }

  return results;
}

// Start the server
async function main() {
  logger.info("Starting MCP DICOM Server...");

  const transport = new StdioServerTransport();
  await server.connect(transport);

  logger.info("MCP DICOM Server is running");

  // Handle shutdown
  process.on("SIGINT", async () => {
    logger.info("Shutting down MCP DICOM Server...");
    await server.close();
    process.exit(0);
  });
}

main().catch((error) => {
  logger.error({ error }, "Failed to start server");
  process.exit(1);
});
