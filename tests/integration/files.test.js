
const request = require('supertest');

// ua: мокаємо Cloudflare R2, але залишаємо реальну тестову БД
jest.mock('../../src/config/s3Client', () => ({
    send: jest.fn(),
}));

const app = require('../../src/app');
const { getAuthToken } = require('../helpers/auth.helper');
const prisma = require('../../src/config/db');
const s3Client = require('../../src/config/s3Client');

describe('File Storage Integration Tests (Cloudflare R2)', () => {
    let token;
    let user;
    let workspace;
    let category;
    let document;

    const createTestFile = async (ownerId = user.id) => {
        return prisma.file.create({
            data: {
                documentId: document.id,
                ownerId,
                fileName: 'test-file.pdf',
                url: 'https://test.r2.dev/test-file.pdf',
                size: 1024,
            },
        });
    };

    beforeEach(async () => {
        jest.clearAllMocks();
        s3Client.send.mockResolvedValue({});

        // ua: підготовка авторизованого користувача
        const auth = await getAuthToken();
        token = auth.token;
        user = auth.user;

        // ua: створення тестового воркспейсу
        workspace = await prisma.workspace.create({
            data: {
                name: 'Storage Test WS',
                ownerId: user.id,
                users: {
                    create: {
                        userId: user.id,
                        role: 'Owner',
                    },
                },
            },
        });

        // ua: створення категорії
        category = await prisma.category.create({
            data: {
                name: 'Assets',
                workspaceId: workspace.id,
            },
        });

        // ua: створення документа
        document = await prisma.document.create({
            data: {
                title: 'Test Doc',
                content: 'Test content',
                categoryId: category.id,
                ownerId: user.id,
            },
        });
    });

    describe('POST /api/files/document/:id', () => {
        // ua: успішне завантаження PDF
        test('should successfully upload a PDF file', async () => {
            const res = await request(app)
                .post(`/api/files/document/${document.id}`)
                .set('Authorization', `Bearer ${token}`)
                .attach('file', Buffer.from('fake-pdf-content'), 'test.pdf');

            expect(res.statusCode).toBe(201);
            expect(res.body.success).toBe(true);
            expect(res.body.data.file).toBeDefined();

            const fileInDb = await prisma.file.findUnique({
                where: { id: res.body.data.file.id },
            });

            expect(fileInDb).not.toBeNull();
            expect(fileInDb.fileName).toBe('test.pdf');
            expect(fileInDb.documentId).toBe(document.id);
            expect(fileInDb.ownerId).toBe(user.id);
            expect(fileInDb.url).toContain('test.pdf');
            expect(fileInDb.size).toBeGreaterThan(0);

            expect(s3Client.send).toHaveBeenCalledTimes(1);
        });

        // ua: успішне завантаження зображення
        test('should successfully upload an image file', async () => {
            const res = await request(app)
                .post(`/api/files/document/${document.id}`)
                .set('Authorization', `Bearer ${token}`)
                .attach('file', Buffer.from('fake-image-content'), {
                    filename: 'image.png',
                    contentType: 'image/png',
                });

            expect(res.statusCode).toBe(201);
            expect(res.body.success).toBe(true);

            const fileInDb = await prisma.file.findUnique({
                where: { id: res.body.data.file.id },
            });

            expect(fileInDb.fileName).toBe('image.png');
            expect(s3Client.send).toHaveBeenCalledTimes(1);
        });

        // ua: перевірка відсутності файлу в запиті
        test('should return 400 if no file is provided', async () => {
            const res = await request(app)
                .post(`/api/files/document/${document.id}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(400);
            expect(s3Client.send).not.toHaveBeenCalled();
        });

        // ua: заборона завантаження непідтримуваного типу файлу
        test('should return 400 if unsupported file type is uploaded', async () => {
            const res = await request(app)
                .post(`/api/files/document/${document.id}`)
                .set('Authorization', `Bearer ${token}`)
                .attach('file', Buffer.from('text-content'), 'test.txt');

            expect(res.statusCode).toBe(400);
            expect(s3Client.send).not.toHaveBeenCalled();
        });

        // ua: перевірка завантаження до неіснуючого документа
        test('should return 404 if document does not exist', async () => {
            const missingDocumentId = `c${'a'.repeat(24)}`;

            const res = await request(app)
                .post(`/api/files/document/${missingDocumentId}`)
                .set('Authorization', `Bearer ${token}`)
                .attach('file', Buffer.from('fake-content'), 'test.pdf');

            expect(res.statusCode).toBe(404);

            const files = await prisma.file.findMany();
            expect(files).toHaveLength(0);
            expect(s3Client.send).not.toHaveBeenCalled();
        });

        // ua: перевірка авторизації
        test('should return 401 if user is not authenticated', async () => {
            const res = await request(app)
                .post(`/api/files/document/${document.id}`)
                .attach('file', Buffer.from('fake-content'), 'test.pdf');

            expect(res.statusCode).toBe(401);
            expect(s3Client.send).not.toHaveBeenCalled();
        });

        // ua: Viewer не має права завантажувати файли
        test('should return 403 if Viewer tries to upload a file', async () => {
            const viewerAuth = await getAuthToken('viewer@test.com');

            await prisma.userWorkspace.create({
                data: {
                    userId: viewerAuth.user.id,
                    workspaceId: workspace.id,
                    role: 'Viewer',
                },
            });

            const res = await request(app)
                .post(`/api/files/document/${document.id}`)
                .set('Authorization', `Bearer ${viewerAuth.token}`)
                .attach('file', Buffer.from('fake-content'), 'test.pdf');

            expect(res.statusCode).toBe(403);
            expect(s3Client.send).not.toHaveBeenCalled();
        });

        // ua: перевірка помилки Cloudflare R2 під час завантаження
        test('should return 500 if R2 upload fails', async () => {
            s3Client.send.mockRejectedValueOnce(new Error('R2 upload error'));

            const res = await request(app)
                .post(`/api/files/document/${document.id}`)
                .set('Authorization', `Bearer ${token}`)
                .attach('file', Buffer.from('fake-content'), 'test.pdf');

            expect(res.statusCode).toBe(500);

            const files = await prisma.file.findMany({
                where: { documentId: document.id },
            });

            expect(files).toHaveLength(0);
            expect(s3Client.send).toHaveBeenCalledTimes(1);
        });
    });

    describe('DELETE /api/files/:id', () => {
        // ua: успішне видалення файлу з R2 та БД
        test('should successfully delete a file', async () => {
            const file = await createTestFile();

            const res = await request(app)
                .delete(`/api/files/${file.id}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(204);

            const fileInDb = await prisma.file.findUnique({
                where: { id: file.id },
            });

            expect(fileInDb).toBeNull();
            expect(s3Client.send).toHaveBeenCalledTimes(1);
        });

        // ua: перевірка видалення неіснуючого файлу
        test('should return 404 if file does not exist', async () => {
            const missingFileId = `c${'b'.repeat(24)}`;

            const res = await request(app)
                .delete(`/api/files/${missingFileId}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(404);
            expect(s3Client.send).not.toHaveBeenCalled();
        });

        // ua: перевірка авторизації під час видалення
        test('should return 401 if user is not authenticated', async () => {
            const file = await createTestFile();

            const res = await request(app)
                .delete(`/api/files/${file.id}`);

            expect(res.statusCode).toBe(401);

            const fileInDb = await prisma.file.findUnique({
                where: { id: file.id },
            });

            expect(fileInDb).not.toBeNull();
            expect(s3Client.send).not.toHaveBeenCalled();
        });

        // ua: Editor не має права видаляти файли
        test('should return 403 if Editor tries to delete a file', async () => {
            const file = await createTestFile();
            const editorAuth = await getAuthToken('editor@test.com');

            await prisma.userWorkspace.create({
                data: {
                    userId: editorAuth.user.id,
                    workspaceId: workspace.id,
                    role: 'Editor',
                },
            });

            const res = await request(app)
                .delete(`/api/files/${file.id}`)
                .set('Authorization', `Bearer ${editorAuth.token}`);

            expect(res.statusCode).toBe(403);

            const fileInDb = await prisma.file.findUnique({
                where: { id: file.id },
            });

            expect(fileInDb).not.toBeNull();
            expect(s3Client.send).not.toHaveBeenCalled();
        });

        // ua: Viewer не має права видаляти файли
        test('should return 403 if Viewer tries to delete a file', async () => {
            const file = await createTestFile();
            const viewerAuth = await getAuthToken('viewer-delete@test.com');

            await prisma.userWorkspace.create({
                data: {
                    userId: viewerAuth.user.id,
                    workspaceId: workspace.id,
                    role: 'Viewer',
                },
            });

            const res = await request(app)
                .delete(`/api/files/${file.id}`)
                .set('Authorization', `Bearer ${viewerAuth.token}`);

            expect(res.statusCode).toBe(403);

            const fileInDb = await prisma.file.findUnique({
                where: { id: file.id },
            });

            expect(fileInDb).not.toBeNull();
            expect(s3Client.send).not.toHaveBeenCalled();
        });

        // ua: перевірка помилки Cloudflare R2 під час видалення
        test('should return 500 if R2 delete fails and keep file in DB', async () => {
            const file = await createTestFile();

            s3Client.send.mockRejectedValueOnce(new Error('R2 delete error'));

            const res = await request(app)
                .delete(`/api/files/${file.id}`)
                .set('Authorization', `Bearer ${token}`);

            expect(res.statusCode).toBe(500);

            const fileInDb = await prisma.file.findUnique({
                where: { id: file.id },
            });

            expect(fileInDb).not.toBeNull();
            expect(s3Client.send).toHaveBeenCalledTimes(1);
        });
    });
});
