const {
    createBoardTaskSchema,
    updateBoardTaskSchema,
    reorderTasksSchema,
} = require('../../../src/validations/kanban.validation');

describe('Board Task Validation', () => {
    describe('createBoardTaskSchema', () => {
        const validData = {
            body: {
                title: 'Implement login',
                columnId: 'column-1',
                description: 'Login functionality',
                priority: 'HIGH',
                dueDate: '2026-12-10T10:00:00.000Z',
            },
        };

        test('should accept valid task data', () => {
            expect(createBoardTaskSchema.safeParse(validData).success).toBe(true);
        });

        test('should accept task without optional fields', () => {
            const result = createBoardTaskSchema.safeParse({
                body: {
                    title: 'New task',
                    columnId: 'column-1',
                },
            });

            expect(result.success).toBe(true);
            expect(result.data.body.priority).toBe('MEDIUM');
        });

        test('should reject missing title', () => {
            expect(
                createBoardTaskSchema.safeParse({
                    body: { columnId: 'column-1' },
                }).success,
            ).toBe(false);
        });

        test('should reject empty title', () => {
            expect(
                createBoardTaskSchema.safeParse({
                    body: {
                        title: '   ',
                        columnId: 'column-1',
                    },
                }).success,
            ).toBe(false);
        });

        test('should reject title longer than 200 characters', () => {
            expect(
                createBoardTaskSchema.safeParse({
                    body: {
                        title: 'a'.repeat(201),
                        columnId: 'column-1',
                    },
                }).success,
            ).toBe(false);
        });

        test('should trim whitespace from title', () => {
            const result = createBoardTaskSchema.safeParse({
                body: {
                    title: '  Implement login  ',
                    columnId: 'column-1',
                },
            });

            expect(result.success).toBe(true);
            expect(result.data.body.title).toBe('Implement login');
        });

        test('should reject missing columnId', () => {
            expect(
                createBoardTaskSchema.safeParse({
                    body: { title: 'New task' },
                }).success,
            ).toBe(false);
        });

        test.each(['LOW', 'MEDIUM', 'HIGH'])(
            'should accept priority %s',
            (priority) => {
                expect(
                    createBoardTaskSchema.safeParse({
                        body: {
                            title: 'New task',
                            columnId: 'column-1',
                            priority,
                        },
                    }).success,
                ).toBe(true);
            },
        );

        test('should reject invalid priority', () => {
            expect(
                createBoardTaskSchema.safeParse({
                    body: {
                        title: 'New task',
                        columnId: 'column-1',
                        priority: 'URGENT',
                    },
                }).success,
            ).toBe(false);
        });

        test('should accept null description', () => {
            expect(
                createBoardTaskSchema.safeParse({
                    body: {
                        title: 'New task',
                        columnId: 'column-1',
                        description: null,
                    },
                }).success,
            ).toBe(true);
        });

        test('should reject non-string description', () => {
            expect(
                createBoardTaskSchema.safeParse({
                    body: {
                        title: 'New task',
                        columnId: 'column-1',
                        description: 123,
                    },
                }).success,
            ).toBe(false);
        });

        test('should accept null dueDate', () => {
            expect(
                createBoardTaskSchema.safeParse({
                    body: {
                        title: 'New task',
                        columnId: 'column-1',
                        dueDate: null,
                    },
                }).success,
            ).toBe(true);
        });

        test('should reject invalid dueDate', () => {
            expect(
                createBoardTaskSchema.safeParse({
                    body: {
                        title: 'New task',
                        columnId: 'column-1',
                        dueDate: 'not-a-date',
                    },
                }).success,
            ).toBe(false);
        });
    });

    describe('updateBoardTaskSchema', () => {
        const validData = {
            body: {
                title: 'Updated task',
                description: 'Updated description',
                columnId: 'column-2',
                priority: 'HIGH',
                dueDate: '2026-12-10T10:00:00.000Z',
                workspaceId: 'workspace-1',
            },
            params: {
                id: 'task-1',
            },
        };

        test('should accept valid update data', () => {
            expect(updateBoardTaskSchema.safeParse(validData).success).toBe(true);
        });

        test('should accept update with only task id', () => {
            expect(
                updateBoardTaskSchema.safeParse({
                    body: {},
                    params: { id: 'task-1' },
                }).success,
            ).toBe(true);
        });

        test('should reject missing task id', () => {
            expect(
                updateBoardTaskSchema.safeParse({
                    body: { title: 'Updated task' },
                    params: {},
                }).success,
            ).toBe(false);
        });

        test('should reject empty task id', () => {
            expect(
                updateBoardTaskSchema.safeParse({
                    body: {},
                    params: { id: '' },
                }).success,
            ).toBe(false);
        });

        test('should reject empty title', () => {
            expect(
                updateBoardTaskSchema.safeParse({
                    body: { title: '   ' },
                    params: { id: 'task-1' },
                }).success,
            ).toBe(false);
        });

        test('should reject title longer than 200 characters', () => {
            expect(
                updateBoardTaskSchema.safeParse({
                    body: { title: 'a'.repeat(201) },
                    params: { id: 'task-1' },
                }).success,
            ).toBe(false);
        });

        test('should accept workspaceId used by access middleware', () => {
            expect(
                updateBoardTaskSchema.safeParse({
                    body: { workspaceId: 'workspace-1' },
                    params: { id: 'task-1' },
                }).success,
            ).toBe(true);
        });

        test('should reject invalid priority', () => {
            expect(
                updateBoardTaskSchema.safeParse({
                    body: { priority: 'URGENT' },
                    params: { id: 'task-1' },
                }).success,
            ).toBe(false);
        });

        test('should reject invalid dueDate', () => {
            expect(
                updateBoardTaskSchema.safeParse({
                    body: { dueDate: 'invalid-date' },
                    params: { id: 'task-1' },
                }).success,
            ).toBe(false);
        });
    });

    describe('reorderTasksSchema', () => {
        const validData = {
            body: {
                tasks: [
                    {
                        id: 'task-1',
                        position: 0,
                        columnId: 'column-1',
                    },
                    {
                        id: 'task-2',
                        position: 1,
                        columnId: 'column-2',
                    },
                ],
            },
        };

        test('should accept valid tasks order', () => {
            expect(reorderTasksSchema.safeParse(validData).success).toBe(true);
        });

        test('should accept empty tasks array', () => {
            expect(
                reorderTasksSchema.safeParse({
                    body: { tasks: [] },
                }).success,
            ).toBe(true);
        });

        test('should reject missing tasks array', () => {
            expect(
                reorderTasksSchema.safeParse({
                    body: {},
                }).success,
            ).toBe(false);
        });

        test('should reject task without id', () => {
            expect(
                reorderTasksSchema.safeParse({
                    body: {
                        tasks: [{ position: 0, columnId: 'column-1' }],
                    },
                }).success,
            ).toBe(false);
        });

        test('should reject task without columnId', () => {
            expect(
                reorderTasksSchema.safeParse({
                    body: {
                        tasks: [{ id: 'task-1', position: 0 }],
                    },
                }).success,
            ).toBe(false);
        });

        test('should reject non-integer position', () => {
            expect(
                reorderTasksSchema.safeParse({
                    body: {
                        tasks: [
                            {
                                id: 'task-1',
                                position: 1.5,
                                columnId: 'column-1',
                            },
                        ],
                    },
                }).success,
            ).toBe(false);
        });

        test('should reject string position', () => {
            expect(
                reorderTasksSchema.safeParse({
                    body: {
                        tasks: [
                            {
                                id: 'task-1',
                                position: '1',
                                columnId: 'column-1',
                            },
                        ],
                    },
                }).success,
            ).toBe(false);
        });
    });
});