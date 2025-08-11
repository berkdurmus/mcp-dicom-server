# MCP DICOM Server Usage Guide

## Quick Start

### 1. Installation and Setup

```bash
# Install dependencies
npm install

# Build the project
npm run build

# Run the server
npm start
```

### 2. Integration with Claude Desktop

Add this configuration to your Claude Desktop settings:

**macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows:** `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "dicom": {
      "command": "node",
      "args": ["/Users/../work/dicom/dist/index.js"],
      "env": {
        "LOG_LEVEL": "info"
      }
    }
  }
}
```

### 3. Example Usage Scenarios

Once integrated with Claude Desktop, you can ask the AI assistant to:

#### Extract Metadata
"Extract metadata from the DICOM file at /path/to/scan.dcm"

#### Search for Tags
"Search for all tags related to 'patient' in /path/to/scan.dcm"

#### Convert to PNG
"Convert the DICOM file /path/to/scan.dcm to PNG format at /path/to/output.png"

#### Batch Processing
"Extract metadata from all DICOM files in /path/to/dicom/folder"

#### Anonymize Files
"Anonymize the DICOM file at /path/to/scan.dcm and save it to /path/to/anonymized.dcm"

## Tool Reference

### dicom_extract_metadata
Extracts comprehensive metadata including:
- Patient information (name, ID)
- Study details (date, time, description)
- Image parameters (dimensions, spacing, orientation)
- Window/level settings
- Modality and manufacturer info

### dicom_get_all_tags
Returns all DICOM tags with:
- Tag identifier (e.g., (0010,0010))
- Value Representation (VR)
- Tag value
- Human-readable description

### dicom_search_tags
Searches tags by keyword matching:
- Tag descriptions
- Tag identifiers
- Tag values

### dicom_convert_to_png
Converts DICOM to PNG with:
- Automatic window/level adjustment
- Proper grayscale mapping
- Support for various bit depths

### dicom_extract_frame
For multi-frame DICOM files:
- Extract specific frames (0-indexed)
- Convert to PNG format

### dicom_anonymize
Removes patient identifiers:
- Patient name, ID, birth date
- Referring physician
- Institution details
- Other PHI fields

### dicom_list_files
Recursively finds DICOM files:
- Searches by extension (.dcm, .dicom)
- Returns full file paths

### dicom_batch_extract_metadata
Batch processes multiple files:
- Extracts metadata from all DICOM files
- Returns success/error status for each

## Testing the Server

### Manual Testing

1. Start the server in development mode:
```bash
npm run dev
```

2. The server will start in stdio mode, ready to receive MCP protocol messages.

### Using with Sample DICOM Files

You can download sample DICOM files from:
- [DICOM Sample Image Sets](https://www.dclunie.com/pixelmed/sampleimages.html)
- [Osirix DICOM Samples](https://www.osirix-viewer.com/resources/dicom-image-library/)

Place them in a `test-data/` folder (gitignored) and test the tools.

## Output Format

All tools return structured JSON [[memory:2966621]]:

```json
{
  "reasoning": "Description of the operation performed",
  "items": [
    // Array of result objects
  ],
  "text": "Human-readable summary of results"
}
```

## Troubleshooting

### Common Issues

1. **"Cannot find module"**: Run `npm install` and `npm run build`
2. **"Failed to parse DICOM"**: Ensure the file is a valid DICOM file
3. **"No pixel data found"**: The DICOM file may not contain image data

### Debug Mode

Enable debug logging:
```bash
LOG_LEVEL=debug npm start
```

## Security Notes

- The anonymization feature is basic and may not remove all PHI
- Always verify anonymized files before sharing
- The server only operates on local files
- No network endpoints are exposed

## Development

### Running in Development Mode
```bash
npm run dev
```

### Project Structure
```
src/
├── index.ts                 # MCP server implementation
├── services/
│   └── dicom.service.ts    # DICOM processing logic [[memory:2966615]]
└── types/
    └── dcmjs.d.ts          # Type definitions
```

### Adding New Tools

1. Add tool definition in `TOOLS` array (index.ts)
2. Implement handler in the switch statement
3. Add corresponding method in DicomService
4. Update this documentation

## Support

For issues or questions:
1. Check the README.md for basic setup
2. Review error messages in debug mode
3. Ensure DICOM files are valid
4. Verify file paths are correct
