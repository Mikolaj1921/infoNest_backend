const {
    createTaskCategorySchema,
    updateTaskCategorySchema,
    reorderCategoriesSchema,
} = require('../../../src/validations/kanban.validation');

describe('Task Category Validation', () => {
    describe('createTaskCategorySchema', () => {
        const validData = {
            body: {
                name: 'To Do',
                workspaceId: 'workspace-1',
            },
        };

        test('should accept valid category data', () => {
            expect(createTaskCategorySchema.safeParse(validData).success).toBe(true);
        });

        test('should reject missing name', () => {
            const result = createTaskCategorySchema.safeParse({
                body: { workspaceId: 'workspace-1' },
            });

            expect(result.success).toBe(false);
        });

        test('should reject missing workspaceId', () => {
            const result = createTaskCategorySchema.safeParse({
                body: { name: 'To Do' },
            });

            expect(result.success).toBe(false);
        });

        test('should reject empty name', () => {
            const result = createTaskCategorySchema.safeParse({
                body: { name: '   ', workspaceId: 'workspace-1' },
            });

            expect(result.success).toBe(false);
        });

        test('should reject name longer than 100 characters', () => {
            const result = createTaskCategorySchema.safeParse({
                body: {
                    name: 'a'.repeat(101),
                    workspaceId: 'workspace-1',
                },
            });

            expect(result.success).toBe(false);
        });

        test('should trim whitespace from name', () => {
            const result = createTaskCategorySchema.safeParse({
                body: {
                    name: '  To Do  ',
                    workspaceId: 'workspace-1',
                },
            });

            expect(result.success).toBe(true);
            expect(result.data.body.name).toBe('To Do');
        });
    });

    describe('updateTaskCategorySchema', () => {
        test('should accept valid category name', () => {
            expect(
                updateTaskCategorySchema.safeParse({
                    body: { name: 'In Progress' },
                }).success,
            ).toBe(true);
        });

        test('should reject missing name', () => {
            expect(
                updateTaskCategorySchema.safeParse({
                    body: {},
                }).success,
            ).toBe(false);
        });

        test('should reject empty name', () => {
            expect(
                updateTaskCategorySchema.safeParse({
                    body: { name: '   ' },
                }).success,
            ).toBe(false);
        });

        test('should reject name longer than 100 characters', () => {
            expect(
                updateTaskCategorySchema.safeParse({
                    body: { name: 'a'.repeat(101) },
                }).success,
            ).toBe(false);
        });
    });

    describe('reorderCategoriesSchema', () => {
        const validData = {
            body: {
                workspaceId: 'workspace-1',
                categories: [
                    { id: 'category-1', position: 0 },
                    { id: 'category-2', position: 1 },
                ],
            },
        };

        test('should accept valid categories order', () => {
            expect(reorderCategoriesSchema.safeParse(validData).success).toBe(true);
        });

        test('should reject missing workspaceId', () => {
            expect(
                reorderCategoriesSchema.safeParse({
                    body: {
                        categories: [{ id: 'category-1', position: 0 }],
                    },
                }).success,
            ).toBe(false);
        });

        test('should reject empty categories array', () => {
            expect(
                reorderCategoriesSchema.safeParse({
                    body: {
                        workspaceId: 'workspace-1',
                        categories: [],
                    },
                }).success,
            ).toBe(false);
        });

        test('should reject category without id', () => {
            expect(
                reorderCategoriesSchema.safeParse({
                    body: {
                        workspaceId: 'workspace-1',
                        categories: [{ position: 0 }],
                    },
                }).success,
            ).toBe(false);
        });

        test('should reject negative position', () => {
            expect(
                reorderCategoriesSchema.safeParse({
                    body: {
                        workspaceId: 'workspace-1',
                        categories: [{ id: 'category-1', position: -1 }],
                    },
                }).success,
            ).toBe(false);
        });

        test('should reject non-integer position', () => {
            expect(
                reorderCategoriesSchema.safeParse({
                    body: {
                        workspaceId: 'workspace-1',
                        categories: [{ id: 'category-1', position: 1.5 }],
                    },
                }).success,
            ).toBe(false);
        });
    });
});