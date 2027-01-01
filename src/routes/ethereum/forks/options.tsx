import { createFileRoute } from '@tanstack/react-router';
import { OptionsPage } from '@/pages/ethereum/forks/options/OptionsPage';

export const Route = createFileRoute('/ethereum/forks/options')({
  component: OptionsPage,
  beforeLoad: () => ({ getBreadcrumb: () => ({ show: false }) }),
});
