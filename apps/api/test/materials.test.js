import test from 'node:test';
import assert from 'node:assert/strict';
import { isConfiguredCloudinaryAsset } from '../src/routes/materials.js';

const cloudName = 'sample-cloud';

test('accepts a raw PDF URL from the configured Cloudinary cloud and public ID', () => {
  assert.equal(isConfiguredCloudinaryAsset(
    'https://res.cloudinary.com/sample-cloud/raw/upload/v1798381922/ethioprep/study-materials/lesson.pdf',
    'ethioprep/study-materials/lesson.pdf',
    'application/pdf',
    cloudName
  ), true);
});

test('accepts an image delivery extension added by Cloudinary', () => {
  assert.equal(isConfiguredCloudinaryAsset(
    'https://res.cloudinary.com/sample-cloud/image/upload/v1798381922/ethioprep/study-materials/image-id.jpg',
    'ethioprep/study-materials/image-id',
    'image/jpeg',
    cloudName
  ), true);
});

test('rejects lookalike hostnames and untrusted delivery domains', () => {
  assert.equal(isConfiguredCloudinaryAsset(
    'https://res.cloudinary.com.attacker.example/sample-cloud/raw/upload/v123/folder/file.pdf',
    'folder/file.pdf', 'application/pdf', cloudName
  ), false);
});

test('rejects a different Cloudinary account, resource type, or public ID', () => {
  assert.equal(isConfiguredCloudinaryAsset(
    'https://res.cloudinary.com/other-cloud/raw/upload/v123/folder/file.pdf',
    'folder/file.pdf', 'application/pdf', cloudName
  ), false);
  assert.equal(isConfiguredCloudinaryAsset(
    'https://res.cloudinary.com/sample-cloud/image/upload/v123/folder/file.jpg',
    'folder/file.jpg', 'application/pdf', cloudName
  ), false);
  assert.equal(isConfiguredCloudinaryAsset(
    'https://res.cloudinary.com/sample-cloud/raw/upload/v123/folder/other.pdf',
    'folder/file.pdf', 'application/pdf', cloudName
  ), false);
});

test('rejects insecure URLs, query strings, and credentials', () => {
  assert.equal(isConfiguredCloudinaryAsset(
    'http://res.cloudinary.com/sample-cloud/raw/upload/v123/folder/file.pdf',
    'folder/file.pdf', 'application/pdf', cloudName
  ), false);
  assert.equal(isConfiguredCloudinaryAsset(
    'https://res.cloudinary.com/sample-cloud/raw/upload/v123/folder/file.pdf?token=x',
    'folder/file.pdf', 'application/pdf', cloudName
  ), false);
  assert.equal(isConfiguredCloudinaryAsset(
    'https://user:pass@res.cloudinary.com/sample-cloud/raw/upload/v123/folder/file.pdf',
    'folder/file.pdf', 'application/pdf', cloudName
  ), false);
});
