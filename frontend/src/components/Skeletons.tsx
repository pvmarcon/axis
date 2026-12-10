import type { ViewName } from '../store/useUIStore';

export function PageSkeleton({ view }: { view: ViewName }) {
  if (view === 'topic') {
    return (
      <div className="flex flex-col h-[calc(100vh-6.2rem)] md:h-[calc(100vh-2.6rem)]">
        <div className="h-14 px-5 border-b ax-hairline flex items-center justify-between">
          <div className="ax-skel h-4 w-48" />
          <div className="flex gap-2">
            <div className="ax-skel h-8 w-20 rounded-full" />
            <div className="ax-skel h-8 w-20 rounded-full" />
          </div>
        </div>
        <div className="flex-1 flex">
          <div className="hidden md:block w-[45%] border-r ax-hairline p-8 space-y-5">
            <div className="ax-skel h-6 w-2/3" />
            <div className="ax-skel h-4 w-full" />
            <div className="ax-skel h-40 w-full rounded-xl" />
          </div>
          <div className="flex-1 p-6 md:p-10 space-y-5 max-w-2xl mx-auto w-full">
            <div className="ax-skel h-9 w-3/4" />
            <div className="ax-skel h-4 w-full" />
            <div className="ax-skel h-28 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (view === 'stats') {
    return (
      <div className="max-w-[1040px] mx-auto px-4 sm:px-6 md:px-12 py-8 space-y-8">
        <div className="space-y-3 pb-6 border-b ax-hairline">
          <div className="ax-skel h-3 w-32" />
          <div className="ax-skel h-9 w-52" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="ax-skel h-16 w-full" />
          <div className="ax-skel h-16 w-full" />
          <div className="ax-skel h-16 w-full" />
          <div className="ax-skel h-16 w-full" />
        </div>
        <div className="ax-skel h-56 w-full rounded-2xl" />
        <div className="ax-skel h-36 w-full rounded-2xl" />
      </div>
    );
  }

  return (
    <div className="max-w-[1040px] mx-auto px-4 sm:px-6 md:px-12 py-8 space-y-8">
      <div className="space-y-3 pb-6 border-b ax-hairline">
        <div className="ax-skel h-3 w-36" />
        <div className="ax-skel h-10 w-3/4 max-w-md" />
      </div>
      <div className="space-y-4">
        <div className="ax-skel h-14 w-full rounded-xl" />
        <div className="ax-skel h-14 w-full rounded-xl" />
        <div className="ax-skel h-14 w-5/6 rounded-xl" />
      </div>
    </div>
  );
}
