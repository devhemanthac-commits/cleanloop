import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { contactMessageSchema } from '@cleanloop/shared';
import { z } from 'zod';
import { apiFetch } from '../../lib/api';
import { PublicLayout } from '../../components/layout/PublicLayout';
import { Alert, Button, Card, Field, Input, Select, Textarea } from '../../components/ui/primitives';

type ContactForm = z.infer<typeof contactMessageSchema>;

export function ContactPage() {
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactForm>({
    resolver: zodResolver(contactMessageSchema),
    defaultValues: { topic: 'general' },
  });

  const onSubmit = async (values: ContactForm) => {
    setServerError(null);
    try {
      const res = await apiFetch<{ ok: boolean; id: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setSubmittedId(res.id);
      reset();
    } catch (err) {
      setServerError((err as Error).message);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <h1 className="text-3xl font-extrabold sm:text-4xl">Contact CleanLoop</h1>
          <p className="text-sm sm:text-base text-[var(--text-secondary)]">
            Reach out about college NSS onboarding, dustbin sponsorship coordination, privacy requests, or accessibility feedback.
          </p>
        </div>

        {submittedId && (
          <Alert variant="success" title="Message received">
            Thank you. Your inquiry reference is <strong>{submittedId}</strong>. Administrators can review it in the moderation queue.
          </Alert>
        )}

        {serverError && <Alert variant="danger">{serverError}</Alert>}

        <Card>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <Field label="Your Name" htmlFor="contact-name" error={errors.name?.message} required>
              <Input id="contact-name" {...register('name')} placeholder="Full name" />
            </Field>

            <Field label="Email Address" htmlFor="contact-email" error={errors.email?.message} required>
              <Input id="contact-email" type="email" {...register('email')} placeholder="you@example.org" />
            </Field>

            <Field label="Topic" htmlFor="contact-topic" error={errors.topic?.message} required>
              <Select id="contact-topic" {...register('topic')}>
                <option value="general">General Question</option>
                <option value="college_onboarding">College NSS Unit Onboarding</option>
                <option value="sponsorship">Dustbin & Cleanup Support</option>
                <option value="privacy">Privacy & Data Inquiry</option>
                <option value="accessibility">Accessibility Feedback</option>
              </Select>
            </Field>

            <Field label="Message" htmlFor="contact-message" error={errors.message?.message} required>
              <Textarea
                id="contact-message"
                {...register('message')}
                placeholder="How can we help?"
              />
            </Field>

            <Button type="submit" loading={isSubmitting}>
              Send Message
            </Button>
          </form>
        </Card>
      </div>
    </PublicLayout>
  );
}
