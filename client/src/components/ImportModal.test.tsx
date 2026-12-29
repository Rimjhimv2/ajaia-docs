import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ImportModal } from './ImportModal';

describe('ImportModal', () => {
  it('validates supported file formats and allows selecting a .md file', () => {
    const onClose = vi.fn();
    const onImported = vi.fn();

    render(<ImportModal open={true} onClose={onClose} onImported={onImported} />);

    expect(screen.getByText(/Supported formats:/i)).toBeInTheDocument();

    const fileInput = screen.getByTestId('import-file-input') as HTMLInputElement;

    // Reject unsupported file
    const badFile = new File(['hello'], 'archive.zip', { type: 'application/zip' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByText(/Unsupported file format/i)).toBeInTheDocument();

    // Accept .md file and pre-populate document title
    const mdFile = new File(['# Notes\nHello'], 'team-notes.md', { type: 'text/markdown' });
    fireEvent.change(fileInput, { target: { files: [mdFile] } });
    expect(screen.queryByText(/Unsupported file format/i)).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('team-notes')).toBeInTheDocument();
  });
});
