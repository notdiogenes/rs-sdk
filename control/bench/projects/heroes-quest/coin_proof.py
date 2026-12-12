"""Reconcile the shop debit separately from the return trip to the slide."""


def return_balance(balance, start, finish, observed, crossings):
    previous = start
    evidence = []
    for gate in crossings:
        if gate['tick'] <= start:
            continue  # Previous travel is already reflected in the shop balance.
        if not (previous <= gate['start'] < gate['tick'] <= finish and gate['gate'] in (2882, 2883)):
            raise ValueError('Crossing outside the return trip')
        if ((gate['fromX'] >= 3268) == gate['east'] or (gate['toX'] >= 3268) != gate['east']):
            raise ValueError('No observed side change at the toll gate')
        cost = 10 if gate['accepted'] else 0
        if gate['before'] != balance or gate['after'] != balance-cost or gate['after'] < 0:
            raise ValueError('Gate debit differs from the observed balance')
        balance, previous = gate['after'], gate['tick']
        evidence.append(gate)
    if observed != balance:
        raise ValueError('Unexplained balance after the return trip')
    return evidence
