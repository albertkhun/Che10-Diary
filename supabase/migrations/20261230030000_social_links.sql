-- Optional social links, edited in Admin > Settings and shown as icons in the footer.
-- Only https:// addresses are accepted, so a link can never run code.
alter table public.settings
  add column youtube_url text not null default '' check (length(youtube_url) <= 300 and youtube_url ~ '^(https://\S+)?$'),
  add column instagram_url text not null default '' check (length(instagram_url) <= 300 and instagram_url ~ '^(https://\S+)?$'),
  add column facebook_url text not null default '' check (length(facebook_url) <= 300 and facebook_url ~ '^(https://\S+)?$');
grant update (youtube_url, instagram_url, facebook_url) on public.settings to authenticated;
