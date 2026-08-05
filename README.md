# Quick Upload

Quickly copy a file from an input directory to an output directory via VS Code's Quick Pick.

## Features

- Trigger the `Quick Upload` command to browse files in a configurable input directory.
- Navigate folders inside the Quick Pick, with a `../` option to go back to the parent directory.
- Copy the selected file to a configurable output directory.
- Sort files and folders by name, file size, or modification time, in ascending or descending order.
- Prompt for confirmation before overwriting an existing file in the output directory.

## Requirements

- VS Code 1.60.0 or later.
- No runtime dependencies; only uses VS Code API and Node.js built-in modules.

## Extension Settings

This extension contributes the following settings:

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `quickUpload.inDir` | `string \| null` | `null` | Input directory to browse. Defaults to the current workspace folder, or the user home directory if no workspace is open. |
| `quickUpload.outDir` | `string \| null` | `null` | **Required.** Output directory where the selected file will be copied. |
| `quickUpload.sortBy` | `string` | `"name"` | Sort QuickPick items by `name`, `size`, or `mtime`. |
| `quickUpload.sortOrder` | `string` | `"asc"` | Sort order: `asc` or `desc`. |
| `quickUpload.showFolders` | `boolean` | `true` | Whether to list folders and allow navigation. When `false`, only files are shown. |

## File Filtering

The Quick Pick input box supports typing to filter file names in real time. Only the file name is matched; file size and modification time are ignored during filtering.

## Usage

1. Open VS Code settings and configure `quickUpload.outDir` (required) and optionally `quickUpload.inDir`.
2. Open the Command Palette (`Ctrl+Shift+P`) and run `Quick Upload`.
3. Use the Quick Pick to navigate folders and select the file you want to copy.

## Known Issues

None.

## Release Notes

### 0.0.1

Initial release of Quick Upload.
