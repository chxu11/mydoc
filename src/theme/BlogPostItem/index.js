import React from 'react';
import BlogPostItem from '@theme-original/BlogPostItem';
import {useBlogPost} from '@docusaurus/plugin-content-blog/client';
import NoteReactions from '@site/src/components/NoteReactions';

/**
 * 包一层主题的 BlogPostItem：列表页保持原样，只在心得详情页正文下方追加「点赞 / 留言 / 阅读数」。
 * 未配置 MYDOC_API_BASE 时 NoteReactions 返回 null，页面与原来完全一致。
 */
export default function BlogPostItemWrapper(props) {
  const {metadata, isBlogPostPage} = useBlogPost();
  const slug = metadata?.frontMatter?.slug || metadata?.slug || '';
  return (
    <>
      <BlogPostItem {...props} />
      {isBlogPostPage ? <NoteReactions slug={slug} /> : null}
    </>
  );
}