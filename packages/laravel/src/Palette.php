<?php

namespace Forehall\Laravel;

/**
 * The colours a room object can take. Tokens only, not free colours: the
 * client decides what each one looks like. New objects are Clay.
 */
enum Palette: string
{
    case Clay = 'clay';
    case Moss = 'moss';
    case Ink = 'ink';
    case Sand = 'sand';
    case Rose = 'rose';
    case Chalk = 'chalk';

    public const self DEFAULT = self::Clay;
}
