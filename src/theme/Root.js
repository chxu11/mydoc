import React from 'react';
import NoteComposer from '@site/src/components/NoteComposer';

/**
 * 全局挂载点：在站点最外层渲染「写心得」面板，
 * 于是任何页面（含博客页、文档页）右下角都能随时开写。
 */
export default function Root({children}) {
  return (
    <>
      {children}
      <NoteComposer />
    </>
  );
}
