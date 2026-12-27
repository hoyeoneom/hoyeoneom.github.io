import { getCollection, type CollectionEntry } from 'astro:content';

export const AUTHOR = '엄호연';

const repository = process.env.GITHUB_REPOSITORY;
export const REPO_URL = repository ? `https://github.com/${repository}` : undefined;

export type Post = CollectionEntry<'posts'>;
export const getPosts = async (): Promise<Post[]> =>
  (await getCollection('posts')).sort((a, b) => a.data.no - b.data.no);
