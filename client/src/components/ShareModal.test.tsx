import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ShareModal } from './ShareModal';
import type { PublicUser, ShareResponse } from '../types';

const owner: PublicUser = {
  id: 'user-maya',
  name: 'Maya Lin',
  email: 'maya@ajaia.dev',
  avatarColor: '#2563EB',
  roleTitle: 'Product Lead',
  isDemo: true,
};

const shares: ShareResponse[] = [
  {
    id: 'share-1',
    userId: 'user-alex',
    role: 'editor',
    createdAt: '2026-12-29T00:00:00.000Z',
    user: {
      id: 'user-alex',
      name: 'Alex Rivera',
      email: 'alex@ajaia.dev',
      avatarColor: '#0D9488',
      roleTitle: 'Staff Engineer',
      isDemo: true,
    },
  },
];

describe('ShareModal', () => {
  it('shows sharing controls for owners and hides management form for non-owners', () => {
    const { rerender } = render(
      <ShareModal
        open={true}
        documentId="doc-1"
        documentTitle="Roadmap"
        isOwner={true}
        owner={owner}
        shares={shares}
        onClose={vi.fn()}
        onSharesUpdated={vi.fn()}
      />
    );

    expect(screen.getByTestId('share-email-input')).toBeInTheDocument();
    expect(screen.getByText('Maya Lin')).toBeInTheDocument();
    expect(screen.getByText('Alex Rivera')).toBeInTheDocument();

    rerender(
      <ShareModal
        open={true}
        documentId="doc-1"
        documentTitle="Roadmap"
        isOwner={false}
        owner={owner}
        shares={shares}
        onClose={vi.fn()}
        onSharesUpdated={vi.fn()}
      />
    );

    expect(screen.queryByTestId('share-email-input')).not.toBeInTheDocument();
    expect(screen.getByText(/Only the document owner can modify/i)).toBeInTheDocument();
  });
});
