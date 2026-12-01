import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { sendProjectRequest } = vi.hoisted(() => ({ sendProjectRequest: vi.fn() }));

vi.mock('@/lib/configurator/share', () => ({ sendProjectRequest }));

import ProjectRequestDialog from './ProjectRequestDialog';

const getShare = vi.fn().mockResolvedValue({ code: 'mzR9hmEe', link: 'http://localhost:3000/configurator/1?partage=mzR9hmEe' });

describe('ProjectRequestDialog', () => {
  beforeEach(() => vi.clearAllMocks());

  it('asks for the name and the e-mail the quote is sent to', async () => {
    sendProjectRequest.mockResolvedValue(undefined);
    render(<ProjectRequestDialog open onOpenChange={vi.fn()} getShare={getShare} price={2050} />);
    const submit = screen.getByRole('button', { name: 'Envoyer ma demande de devis' });

    fireEvent.change(screen.getByLabelText('Prénom'), { target: { value: 'Camille' } });
    fireEvent.change(screen.getByLabelText('Nom'), { target: { value: 'Exemple' } });
    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent('e-mail');
    expect(sendProjectRequest).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'camille@example.com' } });
    fireEvent.click(submit);

    await waitFor(() => expect(screen.getByText('Demande de devis envoyée')).toBeInTheDocument());
    expect(sendProjectRequest).toHaveBeenCalledWith({
      firstName: 'Camille',
      lastName: 'Exemple',
      phone: '',
      email: 'camille@example.com',
      message: '',
      shareCode: 'mzR9hmEe',
      price: 2050,
    });
    expect(screen.getByText('camille@example.com')).toBeInTheDocument();
  });
});
