import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_COMMENT_PHOTO, isCommentPhoto, isCommentResponse } from '../../shared/api.ts';
import { commentRichtext } from './comment.ts';

void test('a comment with a photo is a paragraph a line, then the picture', () => {
  assert.deepEqual(commentRichtext('First line.\r\n\n  Second line.  ', 'https://i.redd.it/x.jpg'), {
    document: [
      { e: 'par', c: [{ e: 'text', t: 'First line.' }] },
      { e: 'par', c: [{ e: 'text', t: 'Second line.' }] },
      { e: 'img', mediaUrl: 'https://i.redd.it/x.jpg', c: 'The truck at the start and at the depot.' },
    ],
  });
});

void test('only a JPEG data URL of a sensible size is taken as a photo', () => {
  assert.equal(isCommentPhoto('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isCommentPhoto('data:image/png;base64,iVBORw0KGgo='), false);
  assert.equal(isCommentPhoto('https://example.com/truck.jpg'), false);
  assert.equal(isCommentPhoto('data:image/jpeg;base64,<script>'), false);
  assert.equal(isCommentPhoto(`data:image/jpeg;base64,${'A'.repeat(MAX_COMMENT_PHOTO)}`), false);
  assert.equal(isCommentPhoto(42), false);
  assert.equal(isCommentResponse({ type: 'comment' }), true);
  assert.equal(isCommentResponse({ type: 'comment', photo: true }), true);
  assert.equal(isCommentResponse({ type: 'comment', photo: 'yes' }), false);
});
