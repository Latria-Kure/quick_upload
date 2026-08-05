import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

interface FileItem extends vscode.QuickPickItem {
    itemKind: 'parent' | 'folder' | 'file';
    fullPath: string;
}

export function activate(context: vscode.ExtensionContext) {
    const disposable = vscode.commands.registerCommand('quickUpload.upload', quickUpload);
    context.subscriptions.push(disposable);
}

async function quickUpload() {
    const config = vscode.workspace.getConfiguration('quickUpload');
    let outDir: string | undefined = config.get<string | null>('outDir') || undefined;
    if (!outDir) {
        vscode.window.showErrorMessage('Quick Upload: outDir is not configured. Please set quickUpload.outDir in settings.');
        return;
    }
    outDir = path.resolve(normalizePath(outDir));

    let inDir: string | undefined = config.get<string | null>('inDir') || undefined;
    if (!inDir) {
        const workspaceFolders = vscode.workspace.workspaceFolders;
        if (workspaceFolders && workspaceFolders.length > 0) {
            inDir = workspaceFolders[0].uri.fsPath;
        } else {
            inDir = os.homedir();
        }
    }
    inDir = path.resolve(normalizePath(inDir));

    const sortBy = config.get<string>('sortBy') || 'name';
    const sortOrder = config.get<string>('sortOrder') || 'asc';
    const showFolders = config.get<boolean>('showFolders') ?? true;

    try {
        const inStat = await fs.promises.stat(inDir);
        if (!inStat.isDirectory()) {
            vscode.window.showErrorMessage(`Quick Upload: inDir is not a directory: ${inDir}`);
            return;
        }
        const outStat = await fs.promises.stat(outDir).catch(() => null);
        if (!outStat) {
            vscode.window.showErrorMessage(`Quick Upload: outDir does not exist: ${outDir}`);
            return;
        }
        if (!outStat.isDirectory()) {
            vscode.window.showErrorMessage(`Quick Upload: outDir is not a directory: ${outDir}`);
            return;
        }
    } catch (err) {
        vscode.window.showErrorMessage(`Quick Upload: failed to access directories: ${err}`);
        return;
    }

    await browseDirectory(inDir, outDir, sortBy, sortOrder, showFolders);
}

async function browseDirectory(currentDir: string, outDir: string, sortBy: string, sortOrder: string, showFolders: boolean) {
    return new Promise<void>((resolve) => {
        const quickPick = vscode.window.createQuickPick<FileItem>();
        quickPick.title = `Quick Upload: ${currentDir}`;
        quickPick.placeholder = showFolders
            ? 'Type to filter file names, select a folder to navigate, or select a file to copy'
            : 'Type to filter file names and select a file to copy';
        quickPick.matchOnDescription = false;
        quickPick.matchOnDetail = false;

        let resolved = false;
        const doResolve = () => {
            if (!resolved) {
                resolved = true;
                quickPick.dispose();
                resolve();
            }
        };

        const loadItems = async () => {
            const items: FileItem[] = [];
            const parentDir = path.dirname(currentDir);
            if (showFolders && parentDir !== currentDir) {
                items.push({
                    label: '../',
                    description: 'Parent directory',
                    itemKind: 'parent',
                    fullPath: parentDir
                });
            }

            const entries = await fs.promises.readdir(currentDir, { withFileTypes: true });
            const stats: { name: string; fullPath: string; isDirectory: boolean; stat: fs.Stats }[] = [];
            for (const entry of entries) {
                const fullPath = path.join(currentDir, entry.name);
                try {
                    const stat = await fs.promises.stat(fullPath);
                    stats.push({ name: entry.name, fullPath, isDirectory: entry.isDirectory(), stat });
                } catch {
                    // ignore files that can't be stat
                }
            }

            stats.sort((a, b) => {
                let cmp = 0;
                if (sortBy === 'size') {
                    cmp = a.stat.size - b.stat.size;
                } else if (sortBy === 'mtime') {
                    cmp = a.stat.mtime.getTime() - b.stat.mtime.getTime();
                } else {
                    cmp = a.name.localeCompare(b.name);
                }
                return sortOrder === 'desc' ? -cmp : cmp;
            });

            const folders = showFolders ? stats.filter(s => s.isDirectory) : [];
            const files = stats.filter(s => !s.isDirectory);

            for (const folder of folders) {
                items.push({
                    label: `$(folder) ${folder.name}`,
                    description: `Folder · ${formatDate(folder.stat.mtime)}`,
                    itemKind: 'folder',
                    fullPath: folder.fullPath
                });
            }

            for (const file of files) {
                items.push({
                    label: `$(file) ${file.name}`,
                    description: `${formatBytes(file.stat.size)} · ${formatDate(file.stat.mtime)}`,
                    itemKind: 'file',
                    fullPath: file.fullPath
                });
            }

            quickPick.items = items;
        };

        loadItems().catch(err => {
            vscode.window.showErrorMessage(`Quick Upload: failed to read directory: ${err}`);
            doResolve();
        });

        quickPick.onDidChangeSelection(async (selection) => {
            if (selection.length === 0) {
                return;
            }
            const item = selection[0];
            quickPick.hide();

            if (item.itemKind === 'parent' || item.itemKind === 'folder') {
                await browseDirectory(item.fullPath, outDir, sortBy, sortOrder, showFolders);
            } else {
                await copyFileToOut(item.fullPath, outDir);
            }
            doResolve();
        });

        quickPick.onDidHide(() => {
            doResolve();
        });

        quickPick.show();
    });
}

async function copyFileToOut(filePath: string, outDir: string) {
    const fileName = path.basename(filePath);
    const destPath = path.join(outDir, fileName);

    try {
        const destStat = await fs.promises.stat(destPath).catch(() => null);
        if (destStat && destStat.isFile()) {
            const answer = await vscode.window.showWarningMessage(
                `File "${fileName}" already exists in outDir. Overwrite?`,
                { modal: true },
                'Overwrite',
                'Cancel'
            );
            if (answer !== 'Overwrite') {
                vscode.window.showInformationMessage('Quick Upload: cancelled.');
                return;
            }
        }

        await fs.promises.copyFile(filePath, destPath);
        vscode.window.showInformationMessage(`Quick Upload: copied "${fileName}" to outDir.`);
    } catch (err) {
        vscode.window.showErrorMessage(`Quick Upload: failed to copy file: ${err}`);
    }
}

function formatDate(date: Date): string {
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatBytes(bytes: number): string {
    if (bytes === 0) { return '0 B'; }
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function normalizePath(input: string): string {
    return input.trim().replace(/^["']|["']$/g, '');
}

export function deactivate() {}
