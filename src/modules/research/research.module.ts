import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ResearchController } from './research.controller';
import { ResearchService } from './research.service';
import { ResearchNote } from './entities/research-note.entity';
import { LlmModule } from '../llm/llm.module';
import { TickersModule } from '../tickers/tickers.module';
import { MarketDataModule } from '../market-data/market-data.module';
import { UsersModule } from '../users/users.module';
import { WatchlistModule } from '../watchlist/watchlist.module';
import { RiskRewardModule } from '../risk-reward/risk-reward.module';
import { PortfolioModule } from '../portfolio/portfolio.module';
import { StockTwitsModule } from '../stocktwits/stocktwits.module';

import { NotificationsModule } from '../notifications/notifications.module';
import { WebPushModule } from '../web-push/web-push.module';

import { QualityScoringService } from './quality-scoring.service';
import { PublicViewController } from './public-view.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([ResearchNote]),
    LlmModule,
    forwardRef(() => TickersModule),
    forwardRef(() => MarketDataModule),
    forwardRef(() => UsersModule),
    forwardRef(() => RiskRewardModule),
    forwardRef(() => WatchlistModule),
    forwardRef(() => PortfolioModule),
    forwardRef(() => StockTwitsModule),
    NotificationsModule,
    WebPushModule,
  ],
  controllers: [ResearchController, PublicViewController],
  providers: [ResearchService, QualityScoringService],
  exports: [ResearchService, QualityScoringService],
})
export class ResearchModule {}
