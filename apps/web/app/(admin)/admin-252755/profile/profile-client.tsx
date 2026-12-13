'use client';

import { useRef, useState } from 'react';
import type { Profile } from '@portfolio/types';
import { adminApi } from '@/lib/admin-api';
import { toProxyMediaUrl } from '@/lib/media-url';
import { TextAreaField, TextField } from '@/components/admin/fields';
import { useAdminForm } from '@/components/admin/use-admin-form';
import { useRouter } from 'next/navigation';

import { useQueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query/keys';
import {
  directUpload,
  usePresign,
  useStorageUpload,
} from '@/lib/query/storage';

export function ProfileClient({ initial }: { initial: Profile }) {
  const router = useRouter();
  const qc = useQueryClient();
  const presign = usePresign();
  const storageUpload = useStorageUpload();
  const resumeInputRef = useRef<HTMLInputElement | null>(null);
  const [resumeStatus, setResumeStatus] = useState<string | null>(null);
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [uploadingResume, setUploadingResume] = useState(false);

  async function handleResumeUpload(file: File) {
    setUploadingResume(true);
    setResumeError(null);
    setResumeStatus('Uploading resume…');
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch('/api/admin/resume', {
        method: 'POST',
        body,
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        fallbackToStorage?: boolean;
        message?: string;
      };
      if (!res.ok) {
        throw new Error(data.message || `Upload failed (${res.status})`);
      }

      const persistResume = async (rawUrl: string, label: string) => {
        const url = toProxyMediaUrl(rawUrl);
        form.set('resume', url);
        try {
          await adminApi.profile.update({ ...form.values, resume: url });
          await Promise.all([
            qc.invalidateQueries({ queryKey: qk.profile() }),
            qc.invalidateQueries({ queryKey: qk.siteContent() }),
            fetch('/api/admin/revalidate', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                tags: ['profile', 'content'],
                paths: ['/', '/about', '/contact'],
              }),
            }).catch(() => undefined),
          ]);
          router.refresh();
          setResumeStatus(`${label} Saved and published site-wide.`);
        } catch {
          setResumeStatus(`${label} Click Save profile below to publish.`);
        }
      };

      if (data.url) {
        await persistResume(
          data.url,
          'Saved to /assets/ashok-bhattarai-resume.pdf.',
        );
        return;
      }

      if (data.fallbackToStorage) {
        let url: string;
        try {
          const sig = await presign.mutateAsync({
            folder: 'profile',
            filename: file.name,
            slug: 'resume',
            contentType: file.type || 'application/pdf',
          });
          url = await directUpload(sig, file);
        } catch {
          const uploaded = await storageUpload.mutateAsync({
            file,
            folder: 'profile',
            slug: 'resume',
          });
          url = uploaded.publicUrl;
        }
        await persistResume(url, 'Uploaded to cloud storage.');
        return;
      }

      throw new Error('Unexpected upload response');
    } catch (err) {
      setResumeStatus(null);
      setResumeError(
        err instanceof Error ? err.message : 'Failed to upload resume PDF',
      );
    } finally {
      setUploadingResume(false);
    }
  }
  const form = useAdminForm<Profile>({
    initial: {
      ...initial,
      resume: toProxyMediaUrl(initial.resume),
    },
    validate: (v) => {
      const e: Record<string, string> = {};
      if (!v.name.trim()) e.name = 'Required';
      if (!v.email.includes('@')) e.email = 'Valid email required';
      if (!v.github.trim()) e.github = 'Required';
      if (!v.description.trim()) e.description = 'Required';
      return e;
    },
    submit: async (values) => {
      await adminApi.profile.update({
        ...values,
        resume: toProxyMediaUrl(values.resume),
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk.profile() }),
        qc.invalidateQueries({ queryKey: qk.siteContent() }),
        fetch('/api/admin/revalidate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            tags: ['profile', 'content'],
            paths: ['/', '/about', '/contact'],
          }),
        }).catch(() => undefined),
      ]);
      router.refresh();
    },
  });

  return (
    <form
      ref={form.formRef as never}
      onSubmit={form.onSubmit}
      className="adm-form"
    >
      <fieldset className="adm-fieldset">
        <legend>Identity</legend>
        <div className="adm-cols">
          <TextField
            id="name"
            label="Name"
            required
            value={form.values.name}
            onChange={(v) => form.set('name', v)}
            error={form.errors.name}
          />
          <TextField
            id="role"
            label="Role"
            required
            value={form.values.role}
            onChange={(v) => form.set('role', v)}
          />
          <TextField
            id="location"
            label="Location"
            required
            value={form.values.location}
            onChange={(v) => form.set('location', v)}
          />
          <TextField
            id="email"
            label="Email"
            required
            type="email"
            value={form.values.email}
            onChange={(v) => form.set('email', v)}
            error={form.errors.email}
          />
          <TextField
            id="github"
            label="GitHub URL"
            required
            type="url"
            value={form.values.github}
            onChange={(v) => form.set('github', v)}
            error={form.errors.github}
          />
          <TextField
            id="linkedin"
            label="LinkedIn URL"
            type="url"
            value={(form.values.linkedin as string) ?? ''}
            onChange={(v) => form.set('linkedin', (v || null) as never)}
          />
          <div
            className="adm-field span-all"
            style={{
              border: '1px solid var(--line)',
              background: '#fff',
              padding: 16,
              display: 'grid',
              gap: 12,
            }}
          >
            <label
              style={{
                fontSize: 12,
                letterSpacing: '0.03em',
                color: 'var(--muted)',
              }}
            >
              Resume (PDF), premium
            </label>
            {form.values.resume ? (
              <div
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  padding: 12,
                  background: 'var(--sunk)',
                  borderRadius: 8,
                }}
              >
                <span
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 8,
                    background: 'var(--ink)',
                    color: '#fff',
                    display: 'grid',
                    placeItems: 'center',
                    fontSize: 16,
                  }}
                >
                  PDF
                </span>
                <div style={{ flex: 1, minWidth: 180 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 500,
                      wordBreak: 'break-all',
                    }}
                  >
                    {form.values.resume}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                    Current resume will be used for “View Resume” and “Download
                    PDF” links site-wide.
                  </div>
                </div>
                <a
                  href={form.values.resume}
                  target="_blank"
                  rel="noreferrer"
                  className="adm-btn tiny"
                  style={{ textDecoration: 'none' }}
                >
                  View ↗
                </a>
                <a
                  href={form.values.resume}
                  download
                  className="adm-btn tiny ghost"
                >
                  Download
                </a>
              </div>
            ) : (
              <p className="adm-hint">No resume set. Upload a PDF below.</p>
            )}
            <div className="adm-field">
              <label htmlFor="resume-file">
                Upload new resume (codebase assets)
              </label>
              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                }}
              >
                <input
                  ref={resumeInputRef}
                  id="resume-file"
                  type="file"
                  accept="application/pdf"
                  disabled={uploadingResume}
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleResumeUpload(file);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  className="adm-btn"
                  disabled={uploadingResume}
                  onClick={() => resumeInputRef.current?.click()}
                >
                  {uploadingResume ? 'Uploading…' : 'Choose PDF…'}
                </button>
                {resumeStatus ? (
                  <span style={{ fontSize: 12, color: 'var(--accent)' }}>
                    {resumeStatus}
                  </span>
                ) : null}
                {resumeError ? (
                  <span style={{ fontSize: 12, color: '#b42318' }}>
                    {resumeError}
                  </span>
                ) : null}
              </div>
              <p className="adm-hint">
                PDF up to 8 MiB. Saves to{' '}
                <code>public/assets/ashok-bhattarai-resume.pdf</code> locally,
                or cloud storage on read-only hosts like Vercel.
              </p>
            </div>
            <TextField
              id="resume-manual"
              label="Resume path or URL"
              value={form.values.resume}
              onChange={(v) => form.set('resume', v)}
              hint="Defaults to /assets/ashok-bhattarai-resume.pdf; upload above updates it automatically."
              placeholder="/assets/ashok-bhattarai-resume.pdf"
            />
          </div>
          <TextField
            id="languages"
            label="Languages"
            value={form.values.languages}
            onChange={(v) => form.set('languages', v)}
            span
          />
          <TextAreaField
            id="description"
            label="Description"
            required
            rows={5}
            value={form.values.description}
            onChange={(v) => form.set('description', v)}
            error={form.errors.description}
            span
          />
        </div>
      </fieldset>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <button type="submit" className="adm-btn primary" disabled={form.busy}>
          {form.busy ? 'Saving…' : 'Save profile'}
        </button>
        <span
          style={{
            color: form.status === 'error' ? 'var(--danger)' : 'var(--muted)',
            fontSize: 13,
          }}
        >
          {form.message}
        </span>
      </div>
    </form>
  );
}
