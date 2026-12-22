import * as React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, TrendingUp } from 'lucide-react';
import { usePosStore } from '@/store/usePosStore';
import { generateSalesForecast } from '@/lib/domain';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

export function ForecastPage() {
  const { orders, products, customers, settings } = usePosStore();
  const [bufferPct, setBufferPct] = React.useState(settings.forecastSafetyBufferPct);

  const forecast = React.useMemo(
    () => generateSalesForecast(orders, products, customers, bufferPct, 14),
    [orders, products, customers, bufferPct]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight">Sales Forecast (Estimates)</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Estimated next-day and 14-day cylinder demand based on historical sales and scheduled B2B hospital deliveries.
          </p>
        </div>
      </div>

      {/* Top Forecast KPIs */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tomorrow&apos;s Predicted Sales ({forecast.tomorrowSummary.dayName})</CardDescription>
            <CardTitle className="text-2xl text-primary">
              {formatCurrency(forecast.tomorrowSummary.expectedRevenue, settings.currencySymbol)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Est. {forecast.tomorrowSummary.expectedUnits} cylinders/items •{' '}
            {forecast.tomorrowSummary.scheduledB2BUnits} scheduled B2B units
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Next 7 Days Projected Revenue</CardDescription>
            <CardTitle className="text-2xl text-emerald-700">
              {formatCurrency(forecast.next7DaysRevenue, settings.currencySymbol)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Est. {forecast.next7DaysUnits} total cylinder/item units across next 7 days
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Refill Safety Buffer</CardDescription>
            <div className="pt-1">
              <Select
                value={String(bufferPct)}
                onChange={(e) => setBufferPct(Number(e.target.value))}
              >
                <option value="0.1">10% Safety Buffer</option>
                <option value="0.2">20% Safety Buffer (Recommended)</option>
                <option value="0.3">30% Peak Season Buffer</option>
              </Select>
            </div>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Combines day-of-week sales history + scheduled hospital/factory deliveries.
          </CardContent>
        </Card>
      </div>

      {/* 14-Day Forecast Chart */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            14-Day Sales &amp; Demand Prediction
          </CardTitle>
          <CardDescription>
            Projected daily revenue ({settings.currencySymbol}) factoring in busy/quiet days and
            Mon/Wed/Fri B2B deliveries.
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72 text-primary">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={forecast.dailyPoints} barCategoryGap="24%">
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="dayName"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
              />
              <Tooltip
                cursor={{ fill: 'hsl(var(--muted))', opacity: 0.5 }}
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  borderColor: 'hsl(var(--border))',
                  borderRadius: '8px',
                  fontSize: '12px',
                }}
                formatter={(value: number) => formatCurrency(value, settings.currencySymbol)}
                labelFormatter={(_label, payload) =>
                  payload?.[0]?.payload?.date
                    ? `${payload[0].payload.dayName} (${payload[0].payload.date})`
                    : ''
                }
              />
              <Bar
                dataKey="expectedRevenue"
                name="Expected Revenue"
                fill="currentColor"
                radius={[6, 6, 0, 0]}
                maxBarSize={24}
              />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Suggested Refill Order Counts */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Suggested Refill Orders &amp; Low-Stock Risk (Next 7 Days)
          </CardTitle>
          <CardDescription>
            Automatically calculates refill plant orders needed to maintain safety buffer.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Gas Product</TableHead>
                <TableHead className="text-right">Current Full</TableHead>
                <TableHead className="text-right">7-Day Demand</TableHead>
                <TableHead className="text-right">Suggested Refill Order</TableHead>
                <TableHead className="text-right">Stock Risk</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {forecast.refillRecommendations.map((rec) => (
                <TableRow key={rec.productId}>
                  <TableCell className="font-medium">{rec.productName}</TableCell>
                  <TableCell className="text-right">
                    {rec.currentFull} / {rec.maxFull}
                  </TableCell>
                  <TableCell className="text-right font-semibold">{rec.predictedNext7Days} tanks</TableCell>
                  <TableCell className="text-right">
                    <span className="font-bold text-primary">
                      {rec.suggestedRefillOrder > 0 ? `+${rec.suggestedRefillOrder} tanks` : 'Sufficient'}
                    </span>
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge
                      variant={
                        rec.risk === 'critical'
                          ? 'destructive'
                          : rec.risk === 'warning'
                          ? 'warning'
                          : 'success'
                      }
                    >
                      {rec.risk.toUpperCase()}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
