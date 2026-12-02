jest.mock('../../../src/services/boardTask.service', () => ({
    createTask: jest.fn(),
    updateTask: jest.fn(),
    deleteTask: jest.fn(),
    reorderTasks: jest.fn(),
    linkDocument: jest.fn(),
    unlinkDocument: jest.fn(),
}));

const boardTaskService = require('../../../src/services/boardTask.service');
const boardTaskController = require('../../../src/controllers/boardTask.controller');

describe('BoardTaskController', () => {
    let req;
    let res;
    let next;

    beforeEach(() => {
        jest.clearAllMocks();

        req = {
            user: { id: 'user-1' },
            body: {},
            params: {},
        };

        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis(),
            send: jest.fn().mockReturnThis(),
        };

        next = jest.fn();
    });

    test('createTask should create task and return 201', async () => {
        const task = { id: 'task-1', title: 'New task' };

        req.body = {
            columnId: 'column-1',
            title: 'New task',
        };

        boardTaskService.createTask.mockResolvedValue(task);

        await boardTaskController.createTask(req, res, next);

        expect(boardTaskService.createTask).toHaveBeenCalledWith(
            'user-1',
            'column-1',
            req.body,
        );
        expect(res.status).toHaveBeenCalledWith(201);
        expect(res.json).toHaveBeenCalledWith({
            success: true,
            data: { task },
        });
    });

    test('updateTask should update task and return 200', async () => {
        const task = { id: 'task-1', title: 'Updated task' };

        req.params.id = 'task-1';
        req.body = { title: 'Updated task' };

        boardTaskService.updateTask.mockResolvedValue(task);

        await boardTaskController.updateTask(req, res, next);

        expect(boardTaskService.updateTask).toHaveBeenCalledWith(
            'task-1',
            req.body,
        );
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({
            success: true,
            data: { task },
        });
    });

    test('deleteTask should delete task and return 204', async () => {
        req.params.id = 'task-1';
        boardTaskService.deleteTask.mockResolvedValue(undefined);

        await boardTaskController.deleteTask(req, res, next);

        expect(boardTaskService.deleteTask).toHaveBeenCalledWith('task-1');
        expect(res.status).toHaveBeenCalledWith(204);
        expect(res.send).toHaveBeenCalled();
    });

    test('reorderTasks should reorder tasks and return 200', async () => {
        const tasks = [
            { id: 'task-1', position: 0, columnId: 'column-1' },
            { id: 'task-2', position: 1, columnId: 'column-1' },
        ];

        req.body.tasks = tasks;
        boardTaskService.reorderTasks.mockResolvedValue([]);

        await boardTaskController.reorderTasks(req, res, next);

        expect(boardTaskService.reorderTasks).toHaveBeenCalledWith(tasks);
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({
            success: true,
            message: 'Tasks reordered successfully',
        });
    });

    test('linkDocument should link document and return 200', async () => {
        const task = {
            id: 'task-1',
            documents: [{ id: 'document-1' }],
        };

        req.params.id = 'task-1';
        req.body.documentId = 'document-1';

        boardTaskService.linkDocument.mockResolvedValue(task);

        await boardTaskController.linkDocument(req, res, next);

        expect(boardTaskService.linkDocument).toHaveBeenCalledWith(
            'task-1',
            'document-1',
        );
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({
            success: true,
            data: { task },
        });
    });

    test('unlinkDocument should unlink document and return 200', async () => {
        const task = { id: 'task-1', documents: [] };

        req.params = {
            id: 'task-1',
            docId: 'document-1',
        };

        boardTaskService.unlinkDocument.mockResolvedValue(task);

        await boardTaskController.unlinkDocument(req, res, next);

        expect(boardTaskService.unlinkDocument).toHaveBeenCalledWith(
            'task-1',
            'document-1',
        );
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({
            success: true,
            data: { task },
        });
    });
});