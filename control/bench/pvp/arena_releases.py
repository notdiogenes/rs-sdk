"""Extract only the trained components Fleet needs from the frozen v1 fighters."""
import json

from permanent import HERE, frozen


def releases():
    def actor(cell, name):
        actors, ids = frozen(cell)
        return actors[ids[name]][1]

    result = {}
    for level in ('1', '30'):
        cell = 'escape'+level
        reaper = actor(cell, 'population-red-g2-alt1')
        result['depth'+level] = actor(cell, 'depth')['population']
        if level == '30':
            result['rushRead'] = actor(cell, 'rush')['rushRead']
            result['reaper'] = reaper['population']
        # Red Open's two Escape openings differ. The full safety-50 kit
        # also uses its learned meal and retreat thresholds.
        opening = {key: reaper[key] for key in ('hybrid', 'confirmProtection', 'tickRows')}
        if level == '1':
            opening.update(freeze=reaper['freeze'], interventions=reaper['interventions'],
                           cover=reaper['walkUnder']['cover'])
        result['opening'+level] = opening
    return result


if __name__ == '__main__':
    (HERE/'arena-releases-model.json').write_text(json.dumps(releases(), indent=2)+'\n')
