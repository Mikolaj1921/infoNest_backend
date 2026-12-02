jest.mock('../../../src/config/db', () => ({
    taskCategory: {
        findUnique: jest.fn(),
    },
    boardTask: {
        count: jest.fn(),
        create: jest.fn(),
        findUnique: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
    },
    document: {
        findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
}));

const prisma = require('../../../src/config/db');
const boardTaskService = require('../../../src/services/boardTask.service');

describe('BoardTaskService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    describe('createTask', () => {
        test('should create a task with the next position', async () => {
            const task = {
                id: 'task-1',
                title: 'Implement login',
                columnId: 'column-1',
                ownerId: 'user-1',
                position: 2,
            };

            prisma.taskCategory.findUnique.mockResolvedValue({
                id: 'column-1',
            });
            prisma.boardTask.count.mockResolvedValue(2);
            prisma.boardTask.create.mockResolvedValue(task);

            const result = await boardTaskService.createTask(
                'user-1',
                'column-1',
                {
                    title: 'Implement login',
                    description: 'Login functionality',
                    priority: 'HIGH',
                    dueDate: '2026-12-10T10:00:00.000Z',
                },
            );

            expect(prisma.taskCategory.findUnique).toHaveBeenCalledWith({
                where: { id: 'column-1' },
            });
            expect(prisma.boardTask.count).toHaveBeenCalledWith({
                where: { columnId: 'column-1' },
            });
            expect(prisma.boardTask.create).toHaveBeenCalledWith({
                data: {
                    title: 'Implement login',
                    description: 'Login functionality',
                    priority: 'HIGH',
                    dueDate: new Date('2026-12-10T10:00:00.000Z'),
                    columnId: 'column-1',
                    ownerId: 'user-1',
                    position: 2,
                },
            });
            expect(result).toEqual(task);
        });

        test('should use default values when optional fields are missing', async () => {
            prisma.taskCategory.findUnique.mockResolvedValue({
                id: 'column-1',
            });
            prisma.boardTask.count.mockResolvedValue(0);
            prisma.boardTask.create.mockResolvedValue({ id: 'task-1' });

            await boardTaskService.createTask('user-1', 'column-1', {
                title: 'New task',
            });

            expect(prisma.boardTask.create).toHaveBeenCalledWith({
                data: {
                    title: 'New task',
                    description: null,
                    priority: 'MEDIUM',
                    dueDate: null,
                    columnId: 'column-1',
                    ownerId: 'user-1',
                    position: 0,
                },
            });
        });

        test('should throw 404 if task column does not exist', async () => {
            prisma.taskCategory.findUnique.mockResolvedValue(null);

            await expect(
                boardTaskService.createTask('user-1', 'missing', {
                    title: 'New task',
                }),
            ).rejects.toMatchObject({
                message: 'Task column not found',
                statusCode: 404,
            });

            expect(prisma.boardTask.count).not.toHaveBeenCalled();
            expect(prisma.boardTask.create).not.toHaveBeenCalled();
        });
    });

    describe('updateTask', () => {
        test('should update task fields', async () => {
            const updatedTask = {
                id: 'task-1',
                title: 'Updated task',
                priority: 'HIGH',
            };

            prisma.boardTask.findUnique.mockResolvedValue({ id: 'task-1' });
            prisma.boardTask.update.mockResolvedValue(updatedTask);

            const result = await boardTaskService.updateTask('task-1', {
                title: 'Updated task',
                priority: 'HIGH',
            });

            expect(prisma.boardTask.update).toHaveBeenCalledWith({
                where: { id: 'task-1' },
                data: {
                    title: 'Updated task',
                    priority: 'HIGH',
                },
            });
            expect(result).toEqual(updatedTask);
        });

        test('should convert dueDate to Date', async () => {
            prisma.boardTask.findUnique.mockResolvedValue({ id: 'task-1' });
            prisma.boardTask.update.mockResolvedValue({ id: 'task-1' });

            await boardTaskService.updateTask('task-1', {
                dueDate: '2026-12-10T10:00:00.000Z',
            });

            expect(prisma.boardTask.update).toHaveBeenCalledWith({
                where: { id: 'task-1' },
                data: {
                    dueDate: new Date('2026-12-10T10:00:00.000Z'),
                },
            });
        });

        test('should remove workspaceId before updating Prisma record', async () => {
            prisma.boardTask.findUnique.mockResolvedValue({ id: 'task-1' });
            prisma.boardTask.update.mockResolvedValue({ id: 'task-1' });

            await boardTaskService.updateTask('task-1', {
                title: 'Updated task',
                workspaceId: 'workspace-1',
            });

            expect(prisma.boardTask.update).toHaveBeenCalledWith({
                where: { id: 'task-1' },
                data: { title: 'Updated task' },
            });
        });

        test('should throw 404 if task does not exist', async () => {
            prisma.boardTask.findUnique.mockResolvedValue(null);

            await expect(
                boardTaskService.updateTask('missing', { title: 'Updated task' }),
            ).rejects.toMatchObject({
                message: 'Task not found',
                statusCode: 404,
            });

            expect(prisma.boardTask.update).not.toHaveBeenCalled();
        });
    });

    describe('deleteTask', () => {
        test('should delete task and return deleted record', async () => {
            const task = { id: 'task-1', title: 'Task' };

            prisma.boardTask.findUnique.mockResolvedValue(task);
            prisma.boardTask.delete.mockResolvedValue(task);

            const result = await boardTaskService.deleteTask('task-1');

            expect(prisma.boardTask.delete).toHaveBeenCalledWith({
                where: { id: 'task-1' },
            });
            expect(result).toEqual(task);
        });

        test('should throw 404 if task does not exist', async () => {
            prisma.boardTask.findUnique.mockResolvedValue(null);

            await expect(
                boardTaskService.deleteTask('missing'),
            ).rejects.toMatchObject({
                message: 'Task not found',
                statusCode: 404,
            });

            expect(prisma.boardTask.delete).not.toHaveBeenCalled();
        });
    });

    describe('reorderTasks', () => {
        test('should update positions and columns for all tasks', async () => {
            const tasks = [
                { id: 'task-1', position: 0, columnId: 'column-2' },
                { id: 'task-2', position: 1, columnId: 'column-1' },
            ];

            const transactionResult = [{ id: 'task-1' }, { id: 'task-2' }];
            prisma.boardTask.update
                .mockResolvedValueOnce(transactionResult[0])
                .mockResolvedValueOnce(transactionResult[1]);
            prisma.$transaction.mockResolvedValue(transactionResult);

            const result = await boardTaskService.reorderTasks(tasks);

            expect(prisma.boardTask.update).toHaveBeenNthCalledWith(1, {
                where: { id: 'task-1' },
                data: { position: 0, columnId: 'column-2' },
            });
            expect(prisma.boardTask.update).toHaveBeenNthCalledWith(2, {
                where: { id: 'task-2' },
                data: { position: 1, columnId: 'column-1' },
            });
            expect(prisma.$transaction).toHaveBeenCalledTimes(1);
            expect(result).toEqual(transactionResult);
        });
    });

    describe('linkDocument', () => {
        test('should link document to task', async () => {
            const updatedTask = {
                id: 'task-1',
                documents: [{ id: 'document-1' }],
            };

            prisma.boardTask.findUnique.mockResolvedValue({ id: 'task-1' });
            prisma.document.findUnique.mockResolvedValue({ id: 'document-1' });
            prisma.boardTask.update.mockResolvedValue(updatedTask);

            const result = await boardTaskService.linkDocument(
                'task-1',
                'document-1',
            );

            expect(prisma.boardTask.update).toHaveBeenCalledWith({
                where: { id: 'task-1' },
                data: {
                    documents: {
                        connect: { id: 'document-1' },
                    },
                },
                include: { documents: true },
            });
            expect(result).toEqual(updatedTask);
        });

        test('should throw 404 if task does not exist', async () => {
            prisma.boardTask.findUnique.mockResolvedValue(null);
            prisma.document.findUnique.mockResolvedValue({ id: 'document-1' });

            await expect(
                boardTaskService.linkDocument('missing', 'document-1'),
            ).rejects.toMatchObject({
                message: 'Task or Document not found',
                statusCode: 404,
            });

            expect(prisma.boardTask.update).not.toHaveBeenCalled();
        });

        test('should throw 404 if document does not exist', async () => {
            prisma.boardTask.findUnique.mockResolvedValue({ id: 'task-1' });
            prisma.document.findUnique.mockResolvedValue(null);

            await expect(
                boardTaskService.linkDocument('task-1', 'missing'),
            ).rejects.toMatchObject({
                message: 'Task or Document not found',
                statusCode: 404,
            });

            expect(prisma.boardTask.update).not.toHaveBeenCalled();
        });
    });

    describe('unlinkDocument', () => {
        test('should unlink document from task', async () => {
            const updatedTask = {
                id: 'task-1',
                documents: [],
            };

            prisma.boardTask.findUnique.mockResolvedValue({ id: 'task-1' });
            prisma.boardTask.update.mockResolvedValue(updatedTask);

            const result = await boardTaskService.unlinkDocument(
                'task-1',
                'document-1',
            );

            expect(prisma.boardTask.update).toHaveBeenCalledWith({
                where: { id: 'task-1' },
                data: {
                    documents: {
                        disconnect: { id: 'document-1' },
                    },
                },
                include: { documents: true },
            });
            expect(result).toEqual(updatedTask);
        });

        test('should throw 404 if task does not exist', async () => {
            prisma.boardTask.findUnique.mockResolvedValue(null);

            await expect(
                boardTaskService.unlinkDocument('missing', 'document-1'),
            ).rejects.toMatchObject({
                message: 'Task not found',
                statusCode: 404,
            });

            expect(prisma.boardTask.update).not.toHaveBeenCalled();
        });
    });
});