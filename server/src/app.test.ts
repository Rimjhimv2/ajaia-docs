import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { DEMO_PASSWORD } from './config.js';
import { createDatabase } from './db.js';
import type Database from 'better-sqlite3';

describe('Ajaia Docs API', () => {
  let db: Database.Database;
  let tempDir: string;
  let app: ReturnType<typeof createApp>;

  async function loginAs(email: string): Promise<string> {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email, password: DEMO_PASSWORD });
    expect(res.status).toBe(200);
    return res.body.token as string;
  }

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajaia-docs-test-'));
    db = createDatabase(':memory:');
    app = createApp({
      db,
      uploadDir: path.join(tempDir, 'uploads'),
      sessionSecret: 'test-session-secret-key-12345',
    });
  });

  afterEach(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('requires authentication and validates demo credentials', async () => {
    const unauth = await request(app).get('/api/documents');
    expect(unauth.status).toBe(401);

    const badPass = await request(app)
      .post('/api/auth/login')
      .send({ email: 'maya@ajaia.dev', password: 'wrong-password' });
    expect(badPass.status).toBe(401);

    const demoUsers = await request(app).get('/api/auth/demo-users');
    expect(demoUsers.status).toBe(200);
    expect(demoUsers.body.users).toHaveLength(3);

    const registered = await request(app).post('/api/auth/register').send({
      name: 'Taylor Brooks',
      email: 'taylor@ajaia.dev',
      password: 'secure-password-123',
      roleTitle: 'QA Engineer',
    });
    expect(registered.status).toBe(201);
    expect(registered.body.user.email).toBe('taylor@ajaia.dev');
    expect(registered.body.token).toBeTruthy();
  });

  it('creates, renames, updates rich-text content, and exports Markdown', async () => {
    const mayaToken = await loginAs('maya@ajaia.dev');

    const created = await request(app)
      .post('/api/documents')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({ title: 'Sprint Retro' });

    expect(created.status).toBe(201);
    const docId = created.body.document.id as string;
    expect(created.body.document.accessRole).toBe('owner');

    const sampleJson = {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: 'What Went Well' }],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [
                {
                  type: 'paragraph',
                  content: [
                    { type: 'text', text: 'Shipped ', marks: [{ type: 'bold' }] },
                    { type: 'text', text: 'on time', marks: [{ type: 'italic' }] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };

    const updated = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({
        title: 'Sprint 14 Retrospective',
        contentJson: sampleJson,
        contentHtml: '<h2>What Went Well</h2><ul><li><p><strong>Shipped </strong><em>on time</em></p></li></ul>',
        plainText: 'What Went Well\nShipped on time',
      });

    expect(updated.status).toBe(200);
    expect(updated.body.document.title).toBe('Sprint 14 Retrospective');

    // Empty title validation
    const invalidRename = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({ title: '   ' });
    expect(invalidRename.status).toBe(400);

    // Reopen and verify persistence
    const fetched = await request(app)
      .get(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(fetched.status).toBe(200);
    expect(fetched.body.document.contentJson).toEqual(sampleJson);

    // Export Markdown
    const exported = await request(app)
      .get(`/api/documents/${docId}/export/markdown`)
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(exported.status).toBe(200);
    expect(exported.text).toContain('# Sprint 14 Retrospective');
    expect(exported.text).toContain('## What Went Well');
    expect(exported.text).toContain('- **Shipped ***on time*');
  });

  it('enforces owner, editor, viewer, and non-collaborator sharing permissions', async () => {
    const mayaToken = await loginAs('maya@ajaia.dev');
    const alexToken = await loginAs('alex@ajaia.dev');

    const created = await request(app)
      .post('/api/documents')
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({ title: 'Confidential Pricing' });
    const docId = created.body.document.id as string;

    // Unshared user cannot read or edit
    const blockedGet = await request(app)
      .get(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${alexToken}`);
    expect(blockedGet.status).toBe(403);

    // Share with Alex as Viewer
    const shareViewer = await request(app)
      .post(`/api/documents/${docId}/shares`)
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({ email: 'alex@ajaia.dev', role: 'viewer' });
    expect(shareViewer.status).toBe(201);

    // Viewer can read, appears in shared scope
    const alexListShared = await request(app)
      .get('/api/documents?scope=shared')
      .set('Authorization', `Bearer ${alexToken}`);
    expect(alexListShared.status).toBe(200);
    expect(alexListShared.body.documents.some((d: { id: string }) => d.id === docId)).toBe(true);

    const viewerEditBlocked = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${alexToken}`)
      .send({ title: 'Hacked Title' });
    expect(viewerEditBlocked.status).toBe(403);

    const viewerAttachmentBlocked = await request(app)
      .post(`/api/documents/${docId}/attachments`)
      .set('Authorization', `Bearer ${alexToken}`)
      .attach('file', Buffer.from('note'), 'note.txt');
    expect(viewerAttachmentBlocked.status).toBe(403);

    // Upgrade Alex to Editor
    const upgradeEditor = await request(app)
      .patch(`/api/documents/${docId}/shares/user-alex`)
      .set('Authorization', `Bearer ${mayaToken}`)
      .send({ role: 'editor' });
    expect(upgradeEditor.status).toBe(200);

    // Editor can rename & update, but cannot manage shares or delete doc
    const editorPatch = await request(app)
      .patch(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${alexToken}`)
      .send({ title: 'Collaborative Pricing Draft' });
    expect(editorPatch.status).toBe(200);

    const editorShareBlocked = await request(app)
      .post(`/api/documents/${docId}/shares`)
      .set('Authorization', `Bearer ${alexToken}`)
      .send({ email: 'sam@ajaia.dev', role: 'viewer' });
    expect(editorShareBlocked.status).toBe(403);

    const editorDeleteBlocked = await request(app)
      .delete(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${alexToken}`);
    expect(editorDeleteBlocked.status).toBe(403);

    // Owner revokes access
    const revoke = await request(app)
      .delete(`/api/documents/${docId}/shares/user-alex`)
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(revoke.status).toBe(200);

    const afterRevoke = await request(app)
      .get(`/api/documents/${docId}`)
      .set('Authorization', `Bearer ${alexToken}`);
    expect(afterRevoke.status).toBe(403);
  });

  it('imports .md/.txt files, rejects unsupported imports, and handles attachments', async () => {
    const mayaToken = await loginAs('maya@ajaia.dev');

    // Reject unsupported file type
    const badImport = await request(app)
      .post('/api/documents/import')
      .set('Authorization', `Bearer ${mayaToken}`)
      .attach('file', Buffer.from('binary'), 'malware.exe');
    expect(badImport.status).toBe(400);
    expect(badImport.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');

    // Import Plain Text (.txt)
    const txtImport = await request(app)
      .post('/api/documents/import')
      .set('Authorization', `Bearer ${mayaToken}`)
      .attach('file', Buffer.from('Line one\nLine two\n\nSecond paragraph'), 'meeting.txt');
    expect(txtImport.status).toBe(201);
    expect(txtImport.body.document.sourceType).toBe('import_txt');
    expect(txtImport.body.document.contentHtml).toContain('<p>Line one<br />Line two</p>');
    expect(txtImport.body.document.contentHtml).toContain('<p>Second paragraph</p>');

    // Import Markdown
    const mdImport = await request(app)
      .post('/api/documents/import')
      .set('Authorization', `Bearer ${mayaToken}`)
      .attach('file', Buffer.from('# Launch Plan\n\n- Task **one**\n- Task _two_\n'), 'launch-plan.md');
    expect(mdImport.status).toBe(201);
    expect(mdImport.body.document.title).toBe('launch-plan');
    expect(mdImport.body.document.sourceType).toBe('import_md');
    expect(mdImport.body.document.contentHtml).toContain('<h1>Launch Plan</h1>');
    expect(mdImport.body.document.contentHtml).toContain('<strong>one</strong>');

    const docId = mdImport.body.document.id as string;

    // Upload an attachment
    const attUpload = await request(app)
      .post(`/api/documents/${docId}/attachments`)
      .set('Authorization', `Bearer ${mayaToken}`)
      .attach('file', Buffer.from('col1,col2\n1,2\n'), 'metrics.csv');
    expect(attUpload.status).toBe(201);
    expect(attUpload.body.attachments).toHaveLength(1);
    const attId = attUpload.body.attachments[0].id as string;

    // Download attachment
    const attDownload = await request(app)
      .get(`/api/documents/${docId}/attachments/${attId}/download`)
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(attDownload.status).toBe(200);
    expect(attDownload.text).toBe('col1,col2\n1,2\n');

    // Delete attachment
    const attDelete = await request(app)
      .delete(`/api/documents/${docId}/attachments/${attId}`)
      .set('Authorization', `Bearer ${mayaToken}`);
    expect(attDelete.status).toBe(200);
    expect(attDelete.body.attachments).toHaveLength(0);
  });
});
