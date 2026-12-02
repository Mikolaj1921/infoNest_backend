jest.mock('../../../src/config/db', () => ({
    workspace: {
        findUnique: jest.fn(),
    },
    taskCategory: {
        aggregate: jest.fn(),
        create: jest.fn(),
        findMany: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
    },
    $transaction: jest.fn(),
}));

const prisma = require('../../../src/config/db');
const taskCategoryService = require('../../../src/services/taskCategory.service');

describe('TaskCategoryService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('createTaskCategory', () => {
        test('should create a category with the next position', async () => {
            const workspace = { id: 'workspace-1' };
            const category = {
                id: 'category-1',
                name: 'To Do',
                workspaceId: 'workspace-1',
                position: 2,
            };

            prisma.workspace.findUnique.mockResolvedValue(workspace);
            prisma.taskCategory.aggregate.mockResolvedValue({
                _max: { position: 1 },
            });
            prisma.taskCategory.create.mockResolvedValue(category);

            const result = await taskCategoryService.createTaskCategory(
                'workspace-1',
                'To Do',
            );

            expect(prisma.workspace.findUnique).toHaveBeenCalledWith({
                where: { id: 'workspace-1' },
            });
            expect(prisma.taskCategory.aggregate).toHaveBeenCalledWith({
                where: { workspaceId: 'workspace-1' },
                _max: { position: true },
            });
            expect(prisma.taskCategory.create).toHaveBeenCalledWith({
                data: {
                    name: 'To Do',
                    workspaceId: 'workspace-1',
                    position: 2,
                },
            });
            expect(result).toEqual(category);
        });

        test('should assign position 0 when there are no categories', async () => {
            prisma.workspace.findUnique.mockResolvedValue({ id: 'workspace-1' });
            prisma.taskCategory.aggregate.mockResolvedValue({
                _max: { position: null },
            });
            prisma.taskCategory.create.mockResolvedValue({
                id: 'category-1',
                position: 0,
            });

            await taskCategoryService.createTaskCategory(
                'workspace-1',
                'To Do',
            );

            expect(prisma.taskCategory.create).toHaveBeenCalledWith({
                data: {
                    name: 'To Do',
                    workspaceId: 'workspace-1',
                    position: 0,
                },
            });
        });

        test('should throw 404 if workspace does not exist', async () => {
            prisma.workspace.findUnique.mockResolvedValue(null);

            await expect(
                taskCategoryService.createTaskCategory('missing', 'To Do'),
            ).rejects.toMatchObject({
                message: 'Workspace not found',
                statusCode: 404,
            });

            expect(prisma.taskCategory.aggregate).not.toHaveBeenCalled();
            expect(prisma.taskCategory.create).not.toHaveBeenCalled();
        });
    });

    describe('getWorkspaceTaskCategories', () => {
        test('should return categories with their tasks and documents', async () => {
            const categories = [
                {
                    id: 'category-1',
                    name: 'To Do',
                    boardTasks: [],
                },
            ];

            prisma.workspace.findUnique.mockResolvedValue({ id: 'workspace-1' });
            prisma.taskCategory.findMany.mockResolvedValue(categories);

            const result =
                await taskCategoryService.getWorkspaceTaskCategories('workspace-1');

            expect(prisma.taskCategory.findMany).toHaveBeenCalledWith({
                where: { workspaceId: 'workspace-1' },
                orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
                include: {
                    boardTasks: {
                        orderBy: { position: 'asc' },
                        include: { documents: true },
                    },
                },
            });
            expect(result).toEqual(categories);
        });

        test('should throw 404 if workspace does not exist', async () => {
            prisma.workspace.findUnique.mockResolvedValue(null);

            await expect(
                taskCategoryService.getWorkspaceTaskCategories('missing'),
            ).rejects.toMatchObject({
                message: 'Workspace not found',
                statusCode: 404,
            });

            expect(prisma.taskCategory.findMany).not.toHaveBeenCalled();
        });
    });

    describe('updateTaskCategory', () => {
        test('should update category name', async () => {
            const category = { id: 'category-1', name: 'Old name' };
            const updatedCategory = { ...category, name: 'In Progress' };

            prisma.taskCategory.findUnique.mockResolvedValue(category);
            prisma.taskCategory.update.mockResolvedValue(updatedCategory);

            const result = await taskCategoryService.updateTaskCategory(
                'category-1',
                'In Progress',
            );

            expect(prisma.taskCategory.update).toHaveBeenCalledWith({
                where: { id: 'category-1' },
                data: { name: 'In Progress' },
            });
            expect(result).toEqual(updatedCategory);
        });

        test('should throw 404 if category does not exist', async () => {
            prisma.taskCategory.findUnique.mockResolvedValue(null);

            await expect(
                taskCategoryService.updateTaskCategory('missing', 'In Progress'),
            ).rejects.toMatchObject({
                message: 'Task column not found',
                statusCode: 404,
            });

            expect(prisma.taskCategory.update).not.toHaveBeenCalled();
        });
    });

    describe('reorderTaskCategories', () => {
        test('should update category positions and return sorted categories', async () => {
            const categories = [
                { id: 'category-2', position: 0 },
                { id: 'category-1', position: 1 },
            ];

            const tx = {
                taskCategory: {
                    findMany: jest
                        .fn()
                        .mockResolvedValueOnce([
                            { id: 'category-1' },
                            { id: 'category-2' },
                        ])
                        .mockResolvedValueOnce(categories),
                    update: jest.fn().mockResolvedValue({}),
                },
            };

            prisma.workspace.findUnique.mockResolvedValue({ id: 'workspace-1' });
            prisma.$transaction.mockImplementation(async (callback) =>
                callback(tx),
            );

            const result = await taskCategoryService.reorderTaskCategories(
                'workspace-1',
                categories,
            );

            expect(tx.taskCategory.findMany).toHaveBeenNthCalledWith(1, {
                where: { workspaceId: 'workspace-1' },
                select: { id: true },
            });

            expect(tx.taskCategory.update).toHaveBeenCalledTimes(2);
            expect(tx.taskCategory.update).toHaveBeenCalledWith({
                where: { id: 'category-2' },
                data: { position: 0 },
            });
            expect(tx.taskCategory.update).toHaveBeenCalledWith({
                where: { id: 'category-1' },
                data: { position: 1 },
            });

            expect(tx.taskCategory.findMany).toHaveBeenLastCalledWith({
                where: { workspaceId: 'workspace-1' },
                orderBy: { position: 'asc' },
            });

            expect(result).toEqual(categories);
        });

        test('should throw 404 if workspace does not exist', async () => {
            prisma.workspace.findUnique.mockResolvedValue(null);

            await expect(
                taskCategoryService.reorderTaskCategories('missing', []),
            ).rejects.toMatchObject({
                message: 'Workspace not found',
                statusCode: 404,
            });

            expect(prisma.$transaction).not.toHaveBeenCalled();
        });

        test('should throw 400 if not all workspace categories are provided', async () => {
            const tx = {
                taskCategory: {
                    findMany: jest.fn().mockResolvedValue([
                        { id: 'category-1' },
                        { id: 'category-2' },
                    ]),
                    update: jest.fn(),
                },
            };

            prisma.workspace.findUnique.mockResolvedValue({ id: 'workspace-1' });
            prisma.$transaction.mockImplementation(async (callback) =>
                callback(tx),
            );

            await expect(
                taskCategoryService.reorderTaskCategories('workspace-1', [
                    { id: 'category-1', position: 0 },
                ]),
            ).rejects.toMatchObject({
                message: 'Invalid task categories for this workspace',
                statusCode: 400,
            });

            expect(tx.taskCategory.update).not.toHaveBeenCalled();
        });

        test('should throw 400 if a category belongs to another workspace', async () => {
            const tx = {
                taskCategory: {
                    findMany: jest.fn().mockResolvedValue([
                        { id: 'category-1' },
                        { id: 'category-2' },
                    ]),
                    update: jest.fn(),
                },
            };

            prisma.workspace.findUnique.mockResolvedValue({ id: 'workspace-1' });
            prisma.$transaction.mockImplementation(async (callback) =>
                callback(tx),
            );

            await expect(
                taskCategoryService.reorderTaskCategories('workspace-1', [
                    { id: 'category-1', position: 0 },
                    { id: 'foreign-category', position: 1 },
                ]),
            ).rejects.toMatchObject({
                message: 'Invalid task categories for this workspace',
                statusCode: 400,
            });

            expect(tx.taskCategory.update).not.toHaveBeenCalled();
        });
    });

    describe('deleteTaskCategory', () => {
        test('should delete category and renumber remaining categories', async () => {
            const category = {
                id: 'category-1',
                workspaceId: 'workspace-1',
            };

            const tx = {
                taskCategory: {
                    delete: jest.fn().mockResolvedValue(category),
                    findMany: jest.fn().mockResolvedValue([
                        { id: 'category-2' },
                        { id: 'category-3' },
                    ]),
                    update: jest.fn().mockResolvedValue({}),
                },
            };

            prisma.taskCategory.findUnique.mockResolvedValue(category);
            prisma.$transaction.mockImplementation(async (callback) =>
                callback(tx),
            );

            const result =
                await taskCategoryService.deleteTaskCategory('category-1');

            expect(tx.taskCategory.delete).toHaveBeenCalledWith({
                where: { id: 'category-1' },
            });
            expect(tx.taskCategory.findMany).toHaveBeenCalledWith({
                where: { workspaceId: 'workspace-1' },
                orderBy: { position: 'asc' },
                select: { id: true },
            });
            expect(tx.taskCategory.update).toHaveBeenCalledTimes(2);
            expect(tx.taskCategory.update).toHaveBeenCalledWith({
                where: { id: 'category-2' },
                data: { position: 0 },
            });
            expect(tx.taskCategory.update).toHaveBeenCalledWith({
                where: { id: 'category-3' },
                data: { position: 1 },
            });
            expect(result).toEqual(category);
        });

        test('should throw 404 if category does not exist', async () => {
            prisma.taskCategory.findUnique.mockResolvedValue(null);

            await expect(
                taskCategoryService.deleteTaskCategory('missing'),
            ).rejects.toMatchObject({
                message: 'Task column not found',
                statusCode: 404,
            });

            expect(prisma.$transaction).not.toHaveBeenCalled();
        });
    });
});