# nature-limited — concurrent replay interrupted by missing state updates

Candidate: `22db8847ce587e521c583851d8ce7e5171baa749`; campaign seed `3215`; fixture seed `166056827567889`. Observed 4 confirmed casts before the controller exited with `waitForTicks(4) safety timeout - no state updates received`. The concurrent game and regression/typecheck work was stopped; neither initial restock nor the full activity earned replay credit. The subsequent serial campaign passed both cases without these concurrent checks.
