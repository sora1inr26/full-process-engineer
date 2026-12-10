import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { EmptyState } from '../components/ui';

export function NotFoundPage() {
  return (
    <EmptyState
      icon={<Compass size={28} />}
      title="这里没有页面"
      description="路径不存在，或者项目已经被删除。"
      action={<Link className="btn btn-primary btn-md" to="/">回到项目总览</Link>}
    />
  );
}
