
const path = require('path');

// ua: перевірка, що використовується саме тестова база даних
const validateTestDatabase = () => {
    const databaseUrl = process.env.DATABASE_URL;

    if (process.env.NODE_ENV !== 'test') {
        throw new Error(
            'Unsafe test environment: NODE_ENV must be "test". Tests aborted.'
        );
    }

    if (!databaseUrl) {
        throw new Error(
            'Unsafe test environment: DATABASE_URL is not defined. Tests aborted.'
        );
    }

    let databaseHost;
    let databaseName;

    try {
        const parsedUrl = new URL(databaseUrl);

        databaseHost = parsedUrl.hostname;
        databaseName = parsedUrl.pathname.replace(/^\/+/, '');
    } catch {
        throw new Error(
            'Unsafe test environment: DATABASE_URL is invalid. Tests aborted.'
        );
    }

    const expectedTestHost =
        'ep-green-smoke-anwilv91-pooler.c-6.us-east-1.aws.neon.tech';

    if (
        databaseHost !== expectedTestHost ||
        databaseName !== 'neondb'
    ) {
        throw new Error(
            `Unsafe database connection: ${databaseHost}/${databaseName}. ` +
            'Expected the dedicated test database. Tests aborted.'
        );
    }
};

// ua: перевірка виконується до імпорту Prisma та будь-якого очищення
validateTestDatabase();

const prisma = require('../src/config/db');

// ua: перевірка, чи поточний тест є інтеграційним
const isIntegrationTest = () => {
    const testPath = expect.getState().testPath || '';
    return testPath.split(path.sep).includes('integration');
};

// ua: очищення тестової бази перед кожним інтеграційним тестом
beforeEach(async () => {
    if (!isIntegrationTest()) return;

    // ua: додаткова перевірка безпосередньо перед очищенням
    validateTestDatabase();

    await prisma.whiteboard.deleteMany();
    await prisma.boardTask.deleteMany();
    await prisma.taskCategory.deleteMany();
    await prisma.activity.deleteMany();
    await prisma.revision.deleteMany();
    await prisma.file.deleteMany();
    await prisma.document.deleteMany();
    await prisma.category.deleteMany();
    await prisma.userWorkspace.deleteMany();
    await prisma.workspace.deleteMany();
    await prisma.notification.deleteMany();
    await prisma.user.deleteMany();
});

// ua: відключення Prisma після інтеграційних тестів
afterAll(async () => {
    if (!isIntegrationTest()) return;

    await prisma.$disconnect();
});
