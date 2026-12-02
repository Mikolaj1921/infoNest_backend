jest.mock('../../../src/services/taskCategory.service', () => ({
    createTaskCategory: jest.fn(),
    getWorkspaceTaskCategories: jest.fn(),
    reorderTaskCategories: jest.fn(),
    updateTaskCategory: jest.fn(),
    deleteTaskCategory: jest.fn(),
}));

const taskCategoryService = require('../../../src/services/taskCategory.service');
const taskCategoryController = require('../../../src/controllers/taskCategory.controller');

describe('TaskCategoryController', () => {
    let req;
    let res;
    let next;

    beforeEach(() => {
        jest.clearAllMocks();

        req = {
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

    test('createCategory should create category and return 201', async () => {
        const category = { id: 'category-1', name: 'To Do' };

        req.body = {
            workspaceId: 'workspace-1',
            name: 'To Do',
        };

        taskCategoryService.createTaskCategory.mockResolvedValue(category);

        await taskCategoryController.createCategory(req, res, next);

        expect(taskCategoryService.createTaskCategory).toHaveBeenCalledWith(
            'workspace-1',
            'To Do',
        );
        expect(res.status).toHaveBeenCalledWith(201);
        expect(res.json).toHaveBeenCalledWith({
            success: true,
            data: { category },
        });
    });

    test('getWorkspaceCategories should return categories', async () => {
        const categories = [{ id: 'category-1', name: 'To Do' }];
        req.params.workspaceId = 'workspace-1';

        taskCategoryService.getWorkspaceTaskCategories.mockResolvedValue(
            categories,
        );

        await taskCategoryController.getWorkspaceCategories(req, res, next);

        expect(
            taskCategoryService.getWorkspaceTaskCategories,
        ).toHaveBeenCalledWith('workspace-1');
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({
            success: true,
            data: { categories },
        });
    });

    test('reorderCategories should reorder categories and return them', async () => {
        const categories = [
            { id: 'category-2', position: 0 },
            { id: 'category-1', position: 1 },
        ];

        req.body = {
            workspaceId: 'workspace-1',
            categories,
        };

        taskCategoryService.reorderTaskCategories.mockResolvedValue(categories);

        await taskCategoryController.reorderCategories(req, res, next);

        expect(taskCategoryService.reorderTaskCategories).toHaveBeenCalledWith(
            'workspace-1',
            categories,
        );
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({
            success: true,
            data: { categories },
        });
    });

    test('updateCategory should update category and return 200', async () => {
        const category = { id: 'category-1', name: 'In Progress' };

        req.params.id = 'category-1';
        req.body.name = 'In Progress';

        taskCategoryService.updateTaskCategory.mockResolvedValue(category);

        await taskCategoryController.updateCategory(req, res, next);

        expect(taskCategoryService.updateTaskCategory).toHaveBeenCalledWith(
            'category-1',
            'In Progress',
        );
        expect(res.status).toHaveBeenCalledWith(200);
        expect(res.json).toHaveBeenCalledWith({
            success: true,
            data: { category },
        });
    });

    test('deleteCategory should delete category and return 204', async () => {
        req.params.id = 'category-1';
        taskCategoryService.deleteTaskCategory.mockResolvedValue(undefined);

        await taskCategoryController.deleteCategory(req, res, next);

        expect(taskCategoryService.deleteTaskCategory).toHaveBeenCalledWith(
            'category-1',
        );
        expect(res.status).toHaveBeenCalledWith(204);
        expect(res.send).toHaveBeenCalled();
    });
});