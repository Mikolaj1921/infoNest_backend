
jest.mock('../../../src/config/db', () => ({
    document: {
        findUnique: jest.fn(),
    },
    file: {
        create: jest.fn(),
        findUnique: jest.fn(),
        delete: jest.fn(),
    },
}));

jest.mock('../../../src/config/s3Client', () => ({
    send: jest.fn(),
}));

jest.mock('../../../src/config/index', () => ({
    R2_BUCKET_NAME: 'test-bucket',
}));

jest.mock('../../../src/services/activity.service', () => ({
    logActivity: jest.fn(),
}));

jest.mock('../../../src/utils/logger', () => ({
    error: jest.fn(),
}));

const prisma = require('../../../src/config/db');
const s3Client = require('../../../src/config/s3Client');
const activityService = require('../../../src/services/activity.service');
const fileService = require('../../../src/services/file.service');

describe('File Service Unit Tests', () => {
    const documentId = 'document-123';
    const fileId = 'file-123';
    const userId = 'user-123';

    const mockDocument = {
        id: documentId,
        category: {
            workspaceId: 'workspace-123',
        },
    };

    const mockFile = {
        id: fileId,
        documentId,
        ownerId: userId,
        fileName: 'test.pdf',
        url: 'https://test.r2.dev/test.pdf',
        size: 1024,
    };

    const mockUpload = {
        originalname: 'test.pdf',
        buffer: Buffer.from('test-content'),
        mimetype: 'application/pdf',
        size: 12,
    };

    beforeEach(() => {
        jest.clearAllMocks();
        s3Client.send.mockResolvedValue({});
        process.env.R2_PUBLIC_URL = 'https://test.r2.dev';
    });

    describe('uploadFile', () => {
        // ua: успішне завантаження файлу
        test('should successfully upload a file', async () => {
            prisma.document.findUnique.mockResolvedValue(mockDocument);
            prisma.file.create.mockResolvedValue(mockFile);

            const result = await fileService.uploadFile(
                mockUpload,
                documentId,
                userId,
            );

            expect(prisma.document.findUnique).toHaveBeenCalledWith({
                where: { id: documentId },
                include: {
                    category: {
                        select: { workspaceId: true },
                    },
                },
            });

            expect(s3Client.send).toHaveBeenCalledTimes(1);

            expect(prisma.file.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    fileName: 'test.pdf',
                    url: expect.stringContaining('https://test.r2.dev/'),
                    size: mockUpload.size,
                    documentId,
                    ownerId: userId,
                }),
            });

            expect(activityService.logActivity).toHaveBeenCalledWith(
                mockDocument.category.workspaceId,
                userId,
                'UPLOAD_FILE',
                fileId,
                mockFile.fileName,
            );

            expect(result).toEqual(mockFile);
        });

        // ua: перевірка декодування некоректно закодованої назви файлу
        test('should decode a mojibake file name', async () => {
            const originalName = 'Тестовий файл.pdf';
            const encodedName = Buffer.from(originalName, 'utf8').toString(
                'latin1',
            );

            prisma.document.findUnique.mockResolvedValue(mockDocument);
            prisma.file.create.mockResolvedValue({
                ...mockFile,
                fileName: originalName,
            });

            await fileService.uploadFile(
                {
                    ...mockUpload,
                    originalname: encodedName,
                },
                documentId,
                userId,
            );

            expect(prisma.file.create).toHaveBeenCalledWith({
                data: expect.objectContaining({
                    fileName: originalName,
                }),
            });
        });

        // ua: перевірка відсутності документа
        test('should throw 404 if document does not exist', async () => {
            prisma.document.findUnique.mockResolvedValue(null);

            await expect(
                fileService.uploadFile(mockUpload, documentId, userId),
            ).rejects.toMatchObject({
                statusCode: 404,
                message: 'Document not found',
            });

            expect(s3Client.send).not.toHaveBeenCalled();
            expect(prisma.file.create).not.toHaveBeenCalled();
        });

        // ua: перевірка помилки R2 під час завантаження
        test('should throw 500 if R2 upload fails', async () => {
            prisma.document.findUnique.mockResolvedValue(mockDocument);
            s3Client.send.mockRejectedValue(new Error('R2 upload error'));

            await expect(
                fileService.uploadFile(mockUpload, documentId, userId),
            ).rejects.toMatchObject({
                statusCode: 500,
                message: 'Failed to upload file to storage',
            });

            expect(prisma.file.create).not.toHaveBeenCalled();
            expect(activityService.logActivity).not.toHaveBeenCalled();
        });
    });

    describe('deleteFile', () => {
        // ua: успішне видалення файлу
        test('should successfully delete a file', async () => {
            prisma.file.findUnique.mockResolvedValue({
                ...mockFile,
                document: {
                    category: {
                        workspaceId: 'workspace-123',
                    },
                },
            });

            prisma.file.delete.mockResolvedValue(mockFile);

            const result = await fileService.deleteFile(fileId);

            expect(prisma.file.findUnique).toHaveBeenCalledWith({
                where: { id: fileId },
                include: {
                    document: {
                        include: {
                            category: {
                                select: { workspaceId: true },
                            },
                        },
                    },
                },
            });

            expect(s3Client.send).toHaveBeenCalledTimes(1);

            expect(prisma.file.delete).toHaveBeenCalledWith({
                where: { id: fileId },
            });

            expect(activityService.logActivity).toHaveBeenCalledWith(
                'workspace-123',
                userId,
                'DELETE_FILE',
                fileId,
                mockFile.fileName,
            );

            expect(result).toEqual({
                ...mockFile,
                document: {
                    category: {
                        workspaceId: 'workspace-123',
                    },
                },
            });
        });

        // ua: перевірка відсутності файлу
        test('should throw 404 if file does not exist', async () => {
            prisma.file.findUnique.mockResolvedValue(null);

            await expect(
                fileService.deleteFile(fileId),
            ).rejects.toMatchObject({
                statusCode: 404,
                message: 'File not found',
            });

            expect(s3Client.send).not.toHaveBeenCalled();
            expect(prisma.file.delete).not.toHaveBeenCalled();
        });

        // ua: перевірка помилки R2 під час видалення
        test('should throw 500 if R2 delete fails', async () => {
            prisma.file.findUnique.mockResolvedValue({
                ...mockFile,
                document: {
                    category: {
                        workspaceId: 'workspace-123',
                    },
                },
            });

            s3Client.send.mockRejectedValue(new Error('R2 delete error'));

            await expect(
                fileService.deleteFile(fileId),
            ).rejects.toMatchObject({
                statusCode: 500,
                message: 'Failed to delete file from cloud storage',
            });

            expect(prisma.file.delete).not.toHaveBeenCalled();
            expect(activityService.logActivity).not.toHaveBeenCalled();
        });
    });
});
