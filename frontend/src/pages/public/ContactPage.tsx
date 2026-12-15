import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation } from '@tanstack/react-query';
import { PublicLayout } from '@/layouts/PublicLayout';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input, Label, Textarea } from '@/components/ui/input';
import { publicService } from '@/services/publicService';
import { useToast } from '@/hooks/useToast';

const contactSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email required'),
  subject: z.string().min(3, 'Subject is required'),
  message: z.string().min(10, 'Message must be at least 10 characters'),
});

type ContactFormValues = z.infer<typeof contactSchema>;

export function ContactPage() {
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactFormValues>({ resolver: zodResolver(contactSchema) });

  const mutation = useMutation({
    mutationFn: (values: ContactFormValues) => publicService.submitContact(values),
    onSuccess: (res) => {
      toast({ variant: 'success', title: 'Inquiry sent', description: res.message });
      reset();
    },
    onError: (err) => {
      toast({ variant: 'error', title: 'Submission failed', description: err.message });
    },
  });

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900">Contact LIFE LINK</h1>
        <p className="mt-2 text-sm text-gray-600">
          Reach our coordination and verification support team regarding hospital onboarding,
          privacy requests, or technical support.
        </p>

        <Card className="mt-8 p-6">
          <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
            <div>
              <Label htmlFor="contact-name">Full Name</Label>
              <Input id="contact-name" {...register('name')} />
              {errors.name && <p className="mt-1 text-xs text-red-600">{errors.name.message}</p>}
            </div>
            <div>
              <Label htmlFor="contact-email">Email</Label>
              <Input id="contact-email" type="email" {...register('email')} />
              {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email.message}</p>}
            </div>
            <div>
              <Label htmlFor="contact-subject">Subject</Label>
              <Input id="contact-subject" {...register('subject')} />
              {errors.subject && (
                <p className="mt-1 text-xs text-red-600">{errors.subject.message}</p>
              )}
            </div>
            <div>
              <Label htmlFor="contact-message">Message</Label>
              <Textarea id="contact-message" {...register('message')} />
              {errors.message && (
                <p className="mt-1 text-xs text-red-600">{errors.message.message}</p>
              )}
            </div>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Sending...' : 'Send Inquiry'}
            </Button>
          </form>
        </Card>
      </div>
    </PublicLayout>
  );
}
