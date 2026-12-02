
jest.mock('../../../src/config/db', () => ({
    workspace: {
        findUnique: jest.fn(),
    },
    whiteboard: {
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
    },
}));

const prisma = require('../../../src/config/db');
const whiteboardService = require('../../../src/services/whiteboard.service');

describe('Whiteboard Service Unit Tests', () => {
    const workspaceId = 'workspace-123';
    const whiteboardId = 'whiteboard-123';

    const mockWhiteboard = {
        id: whiteboardId,
        workspaceId,
        columnId: null,
        elements: [],
        settings: { theme: 'light' },
    };

    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('getOrCreateWhiteboard', () => {
        // ua: отримання існуючої дошки
        test('should return an existing whiteboard', async () => {
            prisma.workspace.findUnique.mockResolvedValue({ id: workspaceId });
            prisma.whiteboard.findFirst.mockResolvedValue(mockWhiteboard);

            const result = await whiteboardService.getOrCreateWhiteboard(
                workspaceId,
            );

            expect(prisma.workspace.findUnique).toHaveBeenCalledWith({
                where: { id: workspaceId },
            });

            expect(prisma.whiteboard.findFirst).toHaveBeenCalledWith({
                where: {
                    workspaceId,
                    columnId: null,
                },
            });

            expect(prisma.whiteboard.create).not.toHaveBeenCalled();
            expect(result).toEqual(mockWhiteboard);
        });

        // ua: автоматичне створення дошки, якщо її ще немає
        test('should create a whiteboard if it does not exist', async () => {
            prisma.workspace.findUnique.mockResolvedValue({ id: workspaceId });
            prisma.whiteboard.findFirst.mockResolvedValue(null);
            prisma.whiteboard.create.mockResolvedValue(mockWhiteboard);

            const result = await whiteboardService.getOrCreateWhiteboard(
                workspaceId,
            );

            expect(prisma.whiteboard.create).toHaveBeenCalledWith({
                data: {
                    workspaceId,
                    columnId: null,
                    elements: [],
                    settings: { theme: 'light' },
                },
            });

            expect(result).toEqual(mockWhiteboard);
        });

        // ua: створення дошки для конкретної колонки
        test('should create a whiteboard for a specific task category', async () => {
            const columnId = 'column-123';

            prisma.workspace.findUnique.mockResolvedValue({ id: workspaceId });
            prisma.whiteboard.findFirst.mockResolvedValue(null);
            prisma.whiteboard.create.mockResolvedValue({
                ...mockWhiteboard,
                columnId,
            });

            await whiteboardService.getOrCreateWhiteboard(
                workspaceId,
                columnId,
            );

            expect(prisma.whiteboard.findFirst).toHaveBeenCalledWith({
                where: {
                    workspaceId,
                    columnId,
                },
            });

            expect(prisma.whiteboard.create).toHaveBeenCalledWith({
                data: {
                    workspaceId,
                    columnId,
                    elements: [],
                    settings: { theme: 'light' },
                },
            });
        });

        // ua: перевірка неіснуючого workspace
        test('should throw 404 if workspace does not exist', async () => {
            prisma.workspace.findUnique.mockResolvedValue(null);

            await expect(
                whiteboardService.getOrCreateWhiteboard(workspaceId),
            ).rejects.toMatchObject({
                statusCode: 404,
                message: 'Workspace not found',
            });

            expect(prisma.whiteboard.findFirst).not.toHaveBeenCalled();
            expect(prisma.whiteboard.create).not.toHaveBeenCalled();
        });
    });

    describe('updateWhiteboard', () => {
        beforeEach(() => {
            jest.spyOn(
                whiteboardService,
                'getWhiteboardForWorkspace',
            ).mockResolvedValue(mockWhiteboard);
        });

        afterEach(() => {
            jest.restoreAllMocks();
        });

        // ua: успішне оновлення елементів дошки
        test('should successfully update whiteboard elements', async () => {
            const elements = [
                {
                    id: 'element-1',
                    type: 'rectangle',
                    x: 100,
                    y: 200,
                },
            ];

            prisma.whiteboard.update.mockResolvedValue({
                ...mockWhiteboard,
                elements,
            });

            const result = await whiteboardService.updateWhiteboard(
                whiteboardId,
                workspaceId,
                { elements },
            );

            expect(whiteboardService.getWhiteboardForWorkspace).toHaveBeenCalledWith(
                whiteboardId,
                workspaceId,
            );

            expect(prisma.whiteboard.update).toHaveBeenCalledWith({
                where: { id: whiteboardId },
                data: { elements },
            });

            expect(result.elements).toEqual(elements);
        });

        // ua: підтримка старого формату масиву елементів
        test('should support legacy array payload', async () => {
            const elements = [
                {
                    id: 'element-1',
                    type: 'text',
                    text: 'Legacy format',
                },
            ];

            prisma.whiteboard.update.mockResolvedValue({
                ...mockWhiteboard,
                elements,
            });

            await whiteboardService.updateWhiteboard(
                whiteboardId,
                workspaceId,
                elements,
            );

            expect(prisma.whiteboard.update).toHaveBeenCalledWith({
                where: { id: whiteboardId },
                data: { elements },
            });
        });

        // ua: очищення HTML-тегів із текстових елементів
        test('should sanitize HTML tags in text elements', async () => {
            const elements = [
                {
                    id: 'element-1',
                    type: 'text',
                    text: '<script>alert("test")</script>',
                },
            ];

            prisma.whiteboard.update.mockResolvedValue(mockWhiteboard);

            await whiteboardService.updateWhiteboard(
                whiteboardId,
                workspaceId,
                { elements },
            );

            expect(prisma.whiteboard.update).toHaveBeenCalledWith({
                where: { id: whiteboardId },
                data: {
                    elements: [
                        {
                            id: 'element-1',
                            type: 'text',
                            text: '&lt;script&gt;alert("test")&lt;/script&gt;',
                        },
                    ],
                },
            });
        });

        // ua: перевірка некоректного формату елементів
        test('should throw 400 if elements payload is invalid', async () => {
            await expect(
                whiteboardService.updateWhiteboard(
                    whiteboardId,
                    workspaceId,
                    { elements: 'invalid' },
                ),
            ).rejects.toMatchObject({
                statusCode: 400,
                message: 'Invalid whiteboard elements payload',
            });

            expect(prisma.whiteboard.update).not.toHaveBeenCalled();
        });
    });

    describe('updateWhiteboardSettings', () => {
        beforeEach(() => {
            jest.spyOn(
                whiteboardService,
                'getWhiteboardForWorkspace',
            ).mockResolvedValue(mockWhiteboard);
        });

        afterEach(() => {
            jest.restoreAllMocks();
        });

        // ua: успішне оновлення налаштувань
        test('should successfully update whiteboard settings', async () => {
            const settings = {
                theme: 'dark',
                gridSize: 20,
                zenModeEnabled: true,
            };

            prisma.whiteboard.update.mockResolvedValue({
                ...mockWhiteboard,
                settings,
            });

            const result = await whiteboardService.updateWhiteboardSettings(
                whiteboardId,
                workspaceId,
                settings,
            );

            expect(prisma.whiteboard.update).toHaveBeenCalledWith({
                where: { id: whiteboardId },
                data: {
                    settings: {
                        theme: 'dark',
                        gridSize: 20,
                        zenModeEnabled: true,
                    },
                },
            });

            expect(result.settings).toEqual(settings);
        });

        // ua: збереження лише дозволених налаштувань
        test('should ignore settings that are not persisted', async () => {
            prisma.whiteboard.update.mockResolvedValue(mockWhiteboard);

            await whiteboardService.updateWhiteboardSettings(
                whiteboardId,
                workspaceId,
                {
                    theme: 'dark',
                    temporaryProperty: true,
                },
            );

            expect(prisma.whiteboard.update).toHaveBeenCalledWith({
                where: { id: whiteboardId },
                data: {
                    settings: {
                        theme: 'dark',
                    },
                },
            });
        });

        // ua: збереження попередніх налаштувань
        test('should preserve existing settings when updating', async () => {
            const existingWhiteboard = {
                ...mockWhiteboard,
                settings: {
                    theme: 'light',
                    gridSize: 10,
                },
            };

            whiteboardService.getWhiteboardForWorkspace.mockResolvedValue(
                existingWhiteboard,
            );

            prisma.whiteboard.update.mockResolvedValue({
                ...existingWhiteboard,
                settings: {
                    theme: 'dark',
                    gridSize: 10,
                },
            });

            await whiteboardService.updateWhiteboardSettings(
                whiteboardId,
                workspaceId,
                { theme: 'dark' },
            );

            expect(prisma.whiteboard.update).toHaveBeenCalledWith({
                where: { id: whiteboardId },
                data: {
                    settings: {
                        theme: 'dark',
                        gridSize: 10,
                    },
                },
            });
        });

        // ua: перевірка некоректного формату налаштувань
        test('should throw 400 if settings are invalid', async () => {
            await expect(
                whiteboardService.updateWhiteboardSettings(
                    whiteboardId,
                    workspaceId,
                    null,
                ),
            ).rejects.toMatchObject({
                statusCode: 400,
                message: 'Invalid whiteboard settings',
            });

            expect(prisma.whiteboard.update).not.toHaveBeenCalled();
        });

        // ua: перевірка відсутності дозволених налаштувань
        test('should throw 400 if no valid settings are provided', async () => {
            await expect(
                whiteboardService.updateWhiteboardSettings(
                    whiteboardId,
                    workspaceId,
                    { temporaryProperty: true },
                ),
            ).rejects.toMatchObject({
                statusCode: 400,
                message: 'No valid whiteboard settings provided',
            });

            expect(prisma.whiteboard.update).not.toHaveBeenCalled();
        });

        // ua: перевірка некоректної теми
        test('should throw 400 if theme is invalid', async () => {
            await expect(
                whiteboardService.updateWhiteboardSettings(
                    whiteboardId,
                    workspaceId,
                    { theme: 'blue' },
                ),
            ).rejects.toMatchObject({
                statusCode: 400,
                message: 'Invalid whiteboard theme',
            });

            expect(prisma.whiteboard.update).not.toHaveBeenCalled();
        });
    });

    describe('getWhiteboardForWorkspace', () => {
        // ua: успішне отримання дошки в межах workspace
        test('should return a whiteboard belonging to the workspace', async () => {
            prisma.whiteboard.findFirst.mockResolvedValue(mockWhiteboard);

            const result = await whiteboardService.getWhiteboardForWorkspace(
                whiteboardId,
                workspaceId,
            );

            expect(prisma.whiteboard.findFirst).toHaveBeenCalledWith({
                where: {
                    id: whiteboardId,
                    workspaceId,
                },
            });

            expect(result).toEqual(mockWhiteboard);
        });

        // ua: перевірка обов'язковості workspaceId
        test('should throw 400 if workspace ID is missing', async () => {
            await expect(
                whiteboardService.getWhiteboardForWorkspace(
                    whiteboardId,
                    '',
                ),
            ).rejects.toMatchObject({
                statusCode: 400,
                message: 'Workspace ID is required',
            });

            expect(prisma.whiteboard.findFirst).not.toHaveBeenCalled();
        });

        // ua: перевірка відсутності дошки в конкретному workspace
        test('should throw 404 if whiteboard does not belong to workspace', async () => {
            prisma.whiteboard.findFirst.mockResolvedValue(null);

            await expect(
                whiteboardService.getWhiteboardForWorkspace(
                    whiteboardId,
                    workspaceId,
                ),
            ).rejects.toMatchObject({
                statusCode: 404,
                message: 'Whiteboard not found in this workspace',
            });
        });
    });
});
