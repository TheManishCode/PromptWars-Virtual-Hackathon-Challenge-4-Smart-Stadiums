-- Remove the two player cards and their media records from every environment.
-- Migration 007 remains immutable because it has already been applied.

delete from content_items
where id in ('player-kane', 'player-suarez');

delete from media_assets
where asset_key in ('player-kane', 'player-suarez');
