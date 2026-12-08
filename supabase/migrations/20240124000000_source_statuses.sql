-- Only genuinely reachable public sources are enabled.
update ysf.sources
set enabled = true, status = 'active', last_error = null, updated_at = now()
where key = 'flru';

update ysf.sources
set enabled = false, status = 'disabled', updated_at = now(),
    last_error = case key
      when 'kwork' then 'Kwork does not expose project cards in public HTML'
      when 'habr_freelance' then 'Habr Freelance returned no public task cards'
      when 'weblancer' then 'Weblancer returned HTTP 403'
      when 'freelancehunt' then 'Freelancehunt returned HTTP 403'
      when 'hhru' then 'hh.ru API returned HTTP 403'
      else last_error
    end
where key in ('kwork', 'habr_freelance', 'weblancer', 'freelancehunt', 'hhru');
